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
