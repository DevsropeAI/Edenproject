# Team workspace migration protection

## Existing production data

The team workspace must not replace or restructure existing
customer bookings, subcontractor accounts, quotations, payments,
projects, or contractor task records.

Internal projects must not be represented by fake customer bookings.

## Migration 015

Version: 015_team_workspace

New business tables:
- team_members
- team_projects
- team_project_members
- team_tasks
- team_task_mail
- team_board_shares

Existing users and bookings are referenced using foreign keys.
Existing accounts and booking records are not backfilled.

Migration 015 permits only the six reviewed CREATE TABLE IF NOT
EXISTS statements. Validate the complete SQL before executing DDL.

## Migration 016

Version: 016_team_time_clock

Adds only team_time_entries.

Historical subcontractor time entries remain in
contractor_time_entries without alteration or backfill.

Internal time entries use a separate project identifier
and retain historical project and task title snapshots.

The same Flutter Time Clock interface is reused through
role-scoped server routing.

Migration 016 requires migration 015 and must execute
through the backup-protected startup migration runner.

Never modify the applied migration history to force
either migration to run again.

## Audit records

Preserve the existing schema_migrations registry permanently.

The additional startup_migration_audit table records:

- Unique execution attempt ID
- Migration version
- Backup reference
- Start timestamp
- Finish timestamp
- Execution status
- Sanitized failure code

The original registry remains the authoritative applied-version list.
The execution audit does not replace it.

Historical migrations remain recorded in the original registry.
Do not fabricate historical backup or execution timestamps.

A started audit entry without a finish timestamp indicates an
interrupted or unresolved execution attempt requiring inspection.

## Email delivery and public board protection

Team task mail uses durable queue records.
An SMTP failure must never delete a task or project.
An accepted SMTP message is not proof of inbox delivery.

Only the authenticated administrator can trigger manual reminders.
Task completion stops future scheduled reminders.
The latest delivery state is displayed to administrators only.

The permanent /project-management route is disabled until
an administrator explicitly publishes it.

Publication does not grant access to private instructions,
customer information, payment records, credentials or email logs.

Unpublishing preserves projects, members, task history,
time entries and migration records.

## Production deployment gates

1. Complete application implementation and regression tests.
2. Verify the actual production schema compatibility.
3. Test migration against a restored, isolated database copy.
4. Compare historical row counts and selected data checksums.
5. Confirm that the backup can be restored.
6. Review pending migration versions.
7. Create a fresh production backup using the existing backup system.
8. Apply the reviewed startup migration.
9. Verify schema_migrations and startup_migration_audit.
10. Verify existing customer and contractor operations.

Never use DROP TABLE, TRUNCATE, destructive ALTER, database reset,
automatic reseeding, or deletion of migration history as a
migration recovery technique.

If a migration fails, stop deployment and preserve the backup,
registry, existing tables and execution audit.

MySQL DDL is not generally transactional across multiple
statements. A partially created additive table may remain after
failure. Inspect the actual schema and repair safely using the
reviewed idempotent migration.

Do not automatically restore a production backup over live data:
doing so could remove writes made after that backup.