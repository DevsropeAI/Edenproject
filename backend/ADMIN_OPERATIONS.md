# Admin leads, projects and task scheduling

Open `/operations` in the admin panel, or select Leads, Projects, Tasks or Schedule in the sidebar.

1. Customer requests appear as leads. Assign an active subcontractor from the lead detail panel, or use the existing Service requests assignment form.
2. Open an assigned lead, name the project and select **Convert to project**. This preserves the same booking ID, customer request, quotation, files and existing history. It does not accept the booking on the subcontractor's behalf or change the price.
3. Open the project and create tasks with a title, instructions, start/end dates and times, and status. Each task is assigned to the project's current subcontractor.
4. Edit tasks to reschedule or update their status. Cancelled tasks remain in history. Tasks and Schedule provide a searchable, chronological agenda across projects.

The editor labels the administrator's browser time zone. Instants are stored in UTC together with the selected browser time zone; agenda entries display their saved time zone. Editing from another time zone translates those instants into that administrator's local time.

Admin assignment and conversion do not require quotation approval. Admin can convert and schedule assigned records even when their older booking status is completed or cancelled; doing so does not reopen the booking or approve its quotation. Writes lock the booking row and require its current version to avoid overwriting concurrent changes.

Deploy the updated backend and admin together. No database migration or new environment variable is required: workflow data is stored in the existing booking JSON. These APIs require the admin key, and the admin page and actions require the admin session. The workflow remains excluded from customer booking responses. The read-only `/api/contractor-workspace` endpoint supplies the signed-in subcontractor with their assigned leads, admin-converted projects, own tasks, schedules and quotation summaries. Leads and Projects in the app follow the admin workflow stage independently of booking acceptance; Tasks and Schedule show only tasks assigned to that subcontractor. The app refreshes automatically every 15 seconds while these screens are open and supports manual refresh. Rebuild and deploy the Flutter app along with the admin and backend.

Verification:

```powershell
node --test backend/admin-operations.test.mjs backend/booking-distribution.test.mjs backend/admin-booking-updates.test.mjs backend/marketplace.test.mjs backend/booking-management.test.mjs
```

Run `npm run build` from `admin` to check the production build.

## Finding assignments and creating multiple tasks

The app's Leads screen has **Active leads** and **Converted** tabs. Converted leads also appear in Projects; conversion does not leave an active lead duplicate. The signed-in account email is shown above the list. Search works across titles, customer, address and request ID. Tasks and Schedule provide status filters.

The admin assignment picker and selected-record panel show the subcontractor's email. **Verify subcontractor visibility** reads the same account-scoped workspace as the mobile app and reports whether that record appears under Active leads or Projects/Converted, with its task count. This is read-only and requires an admin session and admin backend authentication.

Project tasks support multiple records. Use **+ New task** to start a blank task; saving resets the form and preserves the other tasks. **List / Board** changes the view, with board columns grouped by status. Click a task to edit its status. The server returns the updated booking version after each save so consecutive additions use the current version.

Houzz Pro's public guides document a Task Center, per-project/lead task lists, multiple tasks, assignees, due dates and status filters. Our board is an additional view; it is not presented as an exact copy of an undocumented Houzz Kanban feature.

References: https://pro.houzz.com/pro-help/r/how-to-create-and-manage-your-tasks and https://pro.houzz.com/pro-help/r/how-to-use-tasks-on-the-mobile-app

## Project workspace layout

Opening a lead or project from Operations now opens its full workspace. The contextual left sidebar provides Overview, Tasks, Task board and Schedule, plus a link back to the parent list and the original request/quotation.

The task list, four-column status board and chronological schedule occupy the main content area. New task and Edit open a separate, keyboard-accessible right-hand editor. The editor closes after saving; the workspace remains visible with all tasks. Overview keeps assignment, conversion and access-verification controls separate from task management.

This layout update requires rebuilding/redeploying the admin only. The existing backend and mobile data contracts remain unchanged.

## Reference-led mobile workspace and statuses

This update uses the user-provided Houzz Pro screenshots and transcript (YouTube reference `_8XiYtnfE-Q`). Direct video access was unavailable; the implementation is based on the supplied visual and written reference, not a paid Houzz account.

- Contractor sign-in now opens Home: searchable workspace shortcuts, Projects, Leads, Estimates and upcoming tasks. Desktop widths use two columns; phone widths prioritize the workspace and assigned project cards.
- Subcontractor project/lead details provide Overview, Tasks, Schedule and Estimates views. Creation controls are absent. Unsupported areas show an explicit no-shared-content state rather than a blank page.
- Admin Overview can set lead/project workflow statuses, custom labels and colors. Conversion sets the project status to Open and preserves Won as the prior lead outcome. These are independent of legacy booking status and quotation approval.
- The admin project index has List / Status board views. Status definitions used on a record persist with it; the board groups currently loaded records by their saved status.
- Admin workspace Estimates uses the existing itemized quotation editor. Assigned and completed workflow records can receive estimates; sending/approving an estimate does not reopen the booking or alter recorded payment totals. Only customer approval applies proposed request changes.
- Tasks have a schedule phase. Admin Schedule includes a phase-grouped timeline (up to 90 days from the earliest task) and an agenda. Timeline date columns are UTC; item editing and agenda show explicit local/saved time zones.
- The app schedule has a seven-day date strip, Today and week navigation, status filtering and a chronological read-only task list. Times are shown in the device's local time zone.

No database migration is required. Rebuild/redeploy backend, admin and Flutter together. AI estimation, QuickBooks integration, room scanning, selections, and other services shown in the reference video are not newly implemented by this update. Existing payment/invoicing functionality is not represented as a new copy of those external services.

## Contractor sign-out and notifications

More includes Sign out, using the existing logout/token-removal flow and returning to Login. The contractor header now uses the live inbox bell. While subscribed, the inbox refreshes every three seconds; this is foreground polling, not background phone push.

Assignments, project conversion, workflow status changes, estimates, task updates and schedule changes record recipient-scoped events in the same transaction as the booking change. Opening a notification saves a read receipt and navigates to `/contractor-work/:id`, refreshing assigned-work data first. History retains up to 500 events per booking across the latest 500 assigned bookings. Current-state notices cover older projects, estimates and tasks that predate the event log.

Read receipts remain in role-scoped preferences. Notification ownership follows the effective current assignee, and contractor event logs are excluded from customer booking responses. Deploy the backend and rebuild/redeploy Flutter for this update; no admin deployment or database migration is required.
