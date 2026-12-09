# Service booking questions — migration 007

Customers keep the existing property/date/request-type/photo controls, then press
Next. A separate wizard shows one question per screen with Previous/Next and a
progress bar. Final submission uses the existing admin-first booking flow.
Phone and estimated CAD budget remain required system steps. Name is also required
even if its editable default is removed. No SMS, automatic pricing, matching or
assignment behavior has been added.

Admin: Services → Manage booking questions. The separate page starts with the
reference default questions. Edit/remove/reorder them, add text/radio/checkbox
questions, or restore a missing default using the dropdown. Save questions before
testing a new booking. Contact fields remain text. Maximum 40 configurable
questions, 30 options per choice question, 2,000 characters per text answer.
Reference defaults are renovation-oriented; admins can adapt them per service.

The service's versioned schema lives in `service_questionnaires`. Bookings keep
validated question labels, types, answers and schema version under
`details.questionnaire`. Editing a service does not rewrite old requests. Missing
migration 007 falls back to defaults for customers, while admin saving is blocked
with a clear message. No seed or new environment variable is needed.

Endpoints (existing authentication applies):
- Customer GET `/api/services/:id/questions`
- Admin GET/POST `/api/admin/services/:id/questions`

All answers are available to their customer and admin. Full questionnaire snapshots
are excluded from unaccepted contractor responses because custom answers may
contain personal information. Accepted contractors retain the existing full-detail
access. The existing core purpose/status/timeframe remain populated for current
lists, quotation and edit flows.

Migration command after a verified backup and approval on the target database:
`node backend/scripts/migrate-service-questions.mjs`
The versioned migration uses the existing database migration lock, verifies table
columns, records its version after success, and skips applied versions. Startup
does not automatically apply 007.

Local verification on 2026-12-09:
- Backup: `backend/data/backups/eden-before-questions-20261209.sql`, 4,364,921 bytes.
- Dump scanned: no USE, CREATE DATABASE or DROP DATABASE statements.
- Restored into newly created empty `eden_questions_verify_20261209`.
- All 28 original table counts matched source before and after restore.
- Scratch first migration applied; second skipped.
- Local eden migration applied; all original counts unchanged except the expected
  schema_migrations increase from 6 to 7. New table initially empty.
- App-account SELECT/INSERT tested in a rolled-back transaction; no test rows remain.
- Scratch retained. No deployed database or MySQL accounts changed.

Manual checks: edit defaults for one service only, add each answer type, change
order, delete/restore a default, submit a new request on mobile and desktop, use
Previous to check retention, test missing required answers, review answers in the
existing admin queues and customer detail, and verify old bookings still display.
Restart backend and admin locally before testing new endpoints/pages. Deploy
backend, admin and rebuilt Flutter together; run approved 007 on the target after
its own backup. Local database changes do not migrate the deployed server.

Files for this questionnaire feature (earlier font/image-service changes are separate):
- backend/service-questions.mjs and backend/service-questions.test.mjs
- backend/project-request.mjs and backend/server.mjs
- backend/migrations/007_service_questions.review.sql and backend/migrations/runner.mjs
- backend/scripts/migrate-service-questions.mjs and backend/SERVICE_QUESTIONS.md
- admin/app/services/[id]/questions/page.js and question-editor.js
- admin/app/actions.js, dashboard.js, globals.css, project-answers.js, booking-editor.js
- lib/features/home/presentation/screens/service_question_wizard.dart
- lib/features/home/presentation/screens/marketplace_screens.dart and project_request_fields.dart
- test/service_question_wizard_test.dart

Validation completed:
- Admin production build passed.
- Flutter release web build passed with EDEN_API_URL=https://backend.qualitycopilot.ca/api.
- New wizard analysis: no issues. Existing large marketplace screen retains its
  pre-existing style notices; no compilation errors were found.
- 21 Flutter wizard/quotation/date/admin-update regression tests passed.
- Full backend suite passed (168 passed, 1 skipped), followed by the added
  canonical-answer snapshot test and targeted request tests (13 passed).
- No actual production deployment or physical-phone verification was performed.


UI follow-up: choices are edited as individual option rows with Add another option;
new/default questions expand, scroll into view and focus automatically. The customer
wizard ends at a separate Review your request screen; only its Submit request
button returns the completed request for posting. Categories remain hidden in
admin/customer. No additional migration is needed for these UI fixes.
