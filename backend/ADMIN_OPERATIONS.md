# Admin leads, projects and task scheduling

Open `/operations` in the admin panel, or select Leads, Projects, Tasks or Schedule in the sidebar.

1. Customer requests appear as leads. Assign an active subcontractor from the lead detail panel, or use the existing Service requests assignment form.
2. Open an assigned lead, name the project and select **Convert to project**. This preserves the same booking ID, customer request, quotation, files and existing history. It does not accept the booking on the subcontractor's behalf or change the price.
3. Open the project and create tasks with a title, instructions, start/end dates and times, and status. Each task is assigned to the project's current subcontractor.
4. Edit tasks to reschedule or update their status. Cancelled tasks remain in history. Tasks and Schedule provide a searchable, chronological agenda across projects.

The editor labels the administrator's browser time zone. Instants are stored in UTC together with the selected browser time zone; agenda entries display their saved time zone. Editing from another time zone translates those instants into that administrator's local time.

Assignments and conversions preserve existing quotation approval requirements. Cancelled/completed bookings are read-only. Writes lock the booking row and require its current version to avoid overwriting concurrent changes.

Deploy the updated backend and admin together. No database migration or new environment variable is required: workflow data is stored in the existing booking JSON. These APIs require the admin key, and the admin page and actions require the admin session. The metadata is excluded from customer/subcontractor booking responses until the mobile integration is implemented separately.

Verification:

```powershell
node --test backend/admin-operations.test.mjs backend/booking-distribution.test.mjs backend/admin-booking-updates.test.mjs backend/marketplace.test.mjs backend/booking-management.test.mjs
```

Run `npm run build` from `admin` to check the production build.
