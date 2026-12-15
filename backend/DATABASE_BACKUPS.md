# SQL backups and automatic startup migrations

## How updates work

The production backend now connects without seeding services or creating base business tables. Before it listens for requests, it takes the database migration advisory lock and checks `schema_migrations`. Only the explicitly reviewed startup list in `migrations/startup.mjs` is eligible: currently **013 contractor time clock** and **014 email campaigns**. Older migrations are not silently replayed. New changes must be reviewed and registered in that list; putting a `.sql` file in a directory does not execute it.

If all registered versions are applied, startup skips migration work and does not create another backup. If versions are missing, startup first saves a complete SQL export. Only after that succeeds does it apply pending migrations in order. Both current migrations create new tables and use non-overwriting inserts for migration/settings metadata. They do not update/delete customer, booking, project, task or profile records. The version marker is written after schema validation.

Backup failure prevents those migrations from running. Migration validation failure stops startup before the API serves requests. MySQL DDL commits immediately: failure may leave some newly created tables; the reviewed migrations can resume without deleting/replacing existing data. No automatic restore or rollback is performed. A backup is a recovery tool, not a guarantee against every deployment problem.

The shared lock serializes manual backups, these startup migrations and existing migration runners across PM2 processes. A restart waits up to 120 seconds for another operation. If a very large backup is still running, wait for it to complete before restarting again. Do not run unrelated SQL schema changes during an export.

## VPS prerequisites

- The backend machine must have a **MySQL `mysqldump` client compatible with the server**. On an Ubuntu VPS using MySQL, install the MySQL client package if missing. Check with `mysqldump --version`. This implementation uses MySQL options, not the MariaDB dump CLI.
- The existing MySQL connection comes from `backend/.env` / `EDEN_MYSQL_URL`. No database password goes to the browser or command-line arguments.
- The dump account needs permission to read all tables and views and export triggers, routines and events. Configure the required database-specific privileges with your DBA. Do not omit these objects merely to make a partial export succeed.
- Live SQL snapshot exports require InnoDB tables. The service refuses non-transactional base tables instead of claiming a consistent online backup. Ensure enough disk space and a writable private backup directory.
- Existing installations must have `schema_migrations`. A brand-new installation still requires the separate initialization and reviewed baseline migrations.

Optional backend environment settings:

```dotenv
# Defaults to mysqldump on PATH, works on Linux and Windows.
EDEN_MYSQLDUMP_PATH=/usr/bin/mysqldump
# Default: backend/private-backups (never configure a public web directory).
EDEN_BACKUP_DIR=/var/backups/qualitycopilot
# Optional account dedicated to SQL exports. Otherwise uses EDEN_MYSQL_URL credentials.
# EDEN_BACKUP_USER=your_backup_user
# EDEN_BACKUP_PASSWORD=your_backup_password
```

Create the private directory with access for the account running PM2. Keep the existing `.env` values; no new credentials are required if that account already has the needed backup privileges. If the connection URL enables `tls=true`, the dump client uses certificate/hostname verification too.

## Admin workflow

1. Open **Backups** in the admin sidebar.
2. Choose **Create SQL backup**. The page refreshes status while a background process exports the database; it does not buffer the database into Node memory.
3. Wait for **Completed**, then choose **Download .sql**. Save a private copy outside the VPS.
4. Upload/pull code, install changed dependencies, rebuild admin and restart the existing backend/admin PM2 processes. The backend automatically handles registered pending migrations; no separate 013/014 migration command is needed.

The first release containing this module cannot show its UI on an older deployed admin. After obtaining this code but before restarting it, an optional manual backup can be made from the repository root without running migrations or modifying existing database records:

```sh
node backend/scripts/create-database-backup.mjs
```

This prints the backup ID and size. The file is stored as `<ID>.sql` in the private backup directory and will appear in the new admin after deployment. Independently, startup requires another pre-migration backup whenever reviewed pending changes exist.

## Backup scope and access

SQL exports contain schema, table data, views, triggers, routines and events for the configured database, not MySQL server accounts/grants. **Uploaded photos, videos and other files are not in a SQL backup**; copy the application's upload/storage directories separately. Save environment/deployment settings separately too.

Backups contain sensitive customer/account data. Backend access requires the admin API key; the download proxy additionally checks the admin session and streams the SQL response without exposing that key. Files have private directory/file modes on Linux and are excluded from Git. They are never mounted as public assets. Partial, failed and interrupted exports are not offered for download. Exports time out after 30 minutes; a killed/restarted process leaves an interrupted job, which can be retried as a new backup. Successful backups persist across PM2 restarts. With multiple backend machines, use a private shared backup directory; PM2 processes on one machine share the default directory.

There is no automatic retention deletion or restore/upload endpoint. Monitor disk space and archive/remove old exports deliberately using server administration. Large downloads may require suitable reverse-proxy timeouts. The UI lists the latest 100 records. Validate recovery periodically by restoring a copy into a **separate test database**. Do not import over production merely to test a backup.

Technical backup constraints and required privileges: [MySQL mysqldump documentation](https://dev.mysql.com/doc/refman/8.0/en/mysqldump.html).
