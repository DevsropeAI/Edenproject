# Contractor Time Clock — migration 013

Contractors use **More → Time Clock**, or **Track time** on an assigned task. Choose an assigned project, an optional open task, a required subject and a work date. Clock in, pause/resume, and clock out to submit hours. Clocking out does not complete a task. One running or paused timer per contractor is enforced by a database unique constraint, including across multiple Node processes.

Admin opens **Time Clock** (`/time-clock`) from the sidebar. Filter by contractor and work-date range, see currently working/paused contractors, review project/task/subject, actual clock-in/out, elapsed hours and creation date, and approve submitted entries. Approved entries cannot be changed by contractors. The page counters tick locally and refresh work status every 30 seconds. Lists are capped at 1,000 entries; use date filters for older history. Totals describe the displayed/filter-matched entries.

The server records timestamps on each start/pause/resume/stop request. Running time is computed from the last server start timestamp, without per-second database writes or background cron jobs. Paused duration is excluded. Reopening an app reloads saved clock state. Network access is required to change clock state. A worker can stop their old entry after reassignment, but cannot resume it after losing assignment. Work-date selection does not change actual server-recorded clock timestamps. The first client version stores instants in UTC and displays them in the phone's local time; admin displays clock times in its browser time zone, shown beside each entry. Creation time is automatic.

## Deployment

This adds one table and a migration marker; it does not modify existing booking or task records. Review `migrations/013_contractor_time_clock.review.sql` and back up the database. On the VPS, run from the checkout against its **local** MySQL instance using the database name configured in `backend/.env`:

```sh
node backend/scripts/migrate-time-clock.mjs --approved-local-013 --database=YOUR_DATABASE_NAME
```

The script is explicit, idempotent and refuses remote DB hostnames or a mismatched database name. It uses the existing schema migration lock and verifies the one-open-timer index. No migration is run automatically. Until 013 is applied, the new clock APIs return a clear 503 and existing features continue working.

Restart the Node backend after migration, rebuild/restart admin (`cd admin && npm run build`), and rebuild the **original contractor Flutter app** (`flutter build web --release` at repository root). The separate customer app does not need these screens. For native Android, the same Flutter clock UI and APIs are used.

## APIs

- Contractor session: `GET /api/contractor-time-clock` and `POST /api/contractor-time-clock` with `action: start|pause|resume|stop`. Start accepts `projectId`, optional `taskId`, `subject`, optional `workDate`, `timeZone`. Other actions accept the saved entry `id`.
- Admin-key boundary: `GET /api/admin/time-clock?contractor=…&from=YYYY-MM-DD&to=YYYY-MM-DD` and `POST /api/admin/time-clock/:id/approve`.

Task subject is the existing task title. Scheduled start/end are now independently optional; work date is optional and creation date is server-generated. Tasks without a complete time range remain visible in lists, boards and the schedule's undated section. Existing required-date tasks retain their values. No timer automatically changes project/task status or pricing.

This release does not add GPS, offline clock events, payroll calculations, billing rates or Socket.IO. Timers persist on the server; local one-second ticks do not make API calls. The contractor clock screen refreshes server state every 20 seconds while active and on returning to the app.
