# Admin email campaigns — migration 014

The admin **Email** section (`/email`) adds contacts, subject/body templates, campaign drafts and a database-backed sending queue. The backend reuses `EDEN_SMTP_URL` and `EDEN_EMAIL_FROM`; credentials are never returned to admin. Campaign sending requires the configured From address to be `info@qualitycopilot.ca` (a display name is allowed).

## Workflow

1. **Settings:** enter the business name, postal address, reply-to address and daily campaign allowance. The allowance defaults to **200 messages per rolling 24 hours**. Choose a value below the mailbox provider's allowance, leaving room for account/order messages using the same mailbox.
2. **Contacts:** upload `.xlsx` or `.csv` (5 MB; up to 20,000 data rows per import). Choose the worksheet, identify Email/Name/Company columns, inspect the preview and confirm permission to email the list. Old `.xls` files must be saved as `.xlsx` first. A sample CSV is provided.
3. Addresses are trimmed and case-normalized, validated and deduplicated within the file and across imports. Unique database indexes enforce this. Reimporting an existing address never overwrites an unsubscribe/bounce suppression. Gmail dots and plus aliases are not collapsed.
4. **Templates:** save a name, subject and plain-text body. `{{name}}`, `{{email}}` and `{{company}}` are supported. Preview uses example values. Messages are delivered as plain text plus escaped HTML; no arbitrary HTML/scripts or attachments are accepted. Business information and unsubscribe links are appended automatically.
5. Select individual contacts across pages, all visible active contacts, or all matching active contacts. Choose a template and an interval of 1–86,400 seconds; create a draft. Up to 50,000 contacts can be snapshotted into one campaign. Recipient addresses are unique within each campaign. Different campaigns may intentionally target the same contacts.
6. Review the draft/details and its saved subject/body, then **Start sending**. Saving/importing or creating a draft does not send mail. Pause/resume/cancel controls retain progress. Cancellation cannot recall messages already accepted by SMTP; an in-flight message may still finish after Pause/Cancel.

## Background worker and accuracy

The worker runs inside the existing Node API process. No browser tab, Redis or extra PM2 service is needed. Keep the Node backend process running. Multiple Node processes coordinate through a MySQL advisory lock so only one campaign delivery is processed at a time. Queue state and progress survive process restarts.

Each message is addressed to **one recipient**, never a shared To/BCC list. The per-message interval is a minimum gap after processing a message. A global slot prevents simultaneous campaigns from producing bursts. The rolling daily cap counts campaign messages that were SMTP-accepted or have an uncertain result; it does not measure separate transactional emails sent by other parts of the app. Limits are not a guarantee of inbox placement.

Explicit temporary SMTP rejections retry with backoff, up to three attempts. Provider quota/rate-limit responses defer the queue (24 hours for an identified daily limit, otherwise one hour). Authentication/connection/sender-policy failures pause the worker for admin review. Fix the SMTP/domain issue, choose **Settings → Recheck limits / resume worker**, then resume the paused campaign.

An SMTP acceptance is labelled **Accepted**, not “delivered” or “in inbox.” A timeout/crash can happen after the SMTP server accepted the message but before the result was persisted. Exactly-once SMTP delivery cannot be guaranteed. Such ambiguous/stale sending entries become **unknown** and are not automatically resent. Review these before deliberately starting another campaign to those addresses. Message IDs are stable per campaign-recipient record. No open/inbox/spam-placement metrics are claimed. Later asynchronous bounces/complaints from a provider are not integrated in this version; synchronous permanent unknown-mailbox rejections are suppressed.

## Unsubscribe

Every message includes a visible link and `List-Unsubscribe` / `List-Unsubscribe-Post` headers. The public endpoint is:

`https://backend.qualitycopilot.ca/api/email/unsubscribe/<random-token>`

GET shows a confirmation page without changing state (mail link scanners do not opt a contact out). POST unsubscribes immediately and is idempotent, including the RFC one-click form POST. The endpoint exposes no email address or contact details. Pending recipients are rechecked against suppression before sending. A message already in flight can still arrive. Suppression applies to this module's marketing messages; essential account/order emails keep their existing workflow.

`EDEN_EMAIL_PUBLIC_API_URL` optionally overrides the HTTPS API base for unsubscribe links, e.g. `https://backend.qualitycopilot.ca/api`. Configure an externally reachable HTTPS address. SMTP sender authentication/DKIM signing still depends on the mail provider.

## Deployment on database eden

Back up `eden` first. Review `migrations/014_email_campaigns.review.sql`. This migration only creates five new email tables, inserts the singleton email settings row if absent and adds the migration marker. It does not update/delete existing customers, bookings, contractor profiles or task records. The runner checks required columns and deduplication indexes; it will not silently rewrite an incompatible existing table.

The backend now applies reviewed pending migrations 013/014 automatically on startup, **after a successful SQL backup**. See [DATABASE_BACKUPS.md](./DATABASE_BACKUPS.md) for client installation, privileges and the admin download workflow. A separate migration command is no longer needed for normal PM2 restarts. The manual command below remains available for deliberate maintenance with a separately verified backup:

```sh
node backend/scripts/migrate-email-campaigns.mjs --approved-local-014 --database=eden
cd admin
npm ci
npm run build
```

Restart the existing backend and admin processes after installing dependencies and building admin. The backend applies pending reviewed migrations before serving requests and then starts the background queue. If the required pre-migration backup fails, startup stops without applying those migrations; fix the backup configuration and restart. Already-applied versions are skipped.

Keep existing SMTP environment values; no passwords belong in the browser or template. The module can prepare contacts/templates/drafts without SMTP, but cannot start a campaign until SMTP, sender identity and the footer address are configured. There is no auto-created campaign or seeded recipient list. No real emails are sent by tests.

## Provider limits and delivery

At the time of implementation, public DNS for `qualitycopilot.ca` returned Hostinger MX records, an SPF include for Hostinger and a DMARC record with `p=none`. This is not a verification of DKIM signing, alignment, reputation, plan quota or actual delivery. Verify these in the provider's dashboard and on a received test message.

- Hostinger mailbox allowances depend on the plan: <https://www.hostinger.com/support/4625828-parameters-and-limits-of-hostinger-email/>
- Hostinger mass-mail guidance: <https://www.hostinger.com/support/1583510-is-mass-mailing-supported-at-hostinger/>
- Gmail sender requirements, including requirements for 5,000+ messages/day to personal Gmail accounts: <https://support.google.com/mail/answer/14229414>

Sending 5,000 messages does not automatically mean spam, but sending to an unpermissioned list, sudden volume spikes, failed authentication, poor reputation or provider limits can cause rejection/spam placement. Pacing alone does not solve these. Start with a small permission-based pilot. For regular large campaigns, use a provider/SMTP plan explicitly approved for that volume and maintain the same authenticated sender identity.
