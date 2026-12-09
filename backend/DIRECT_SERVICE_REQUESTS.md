# Direct questionnaire requests and unified admin queue

Service cards on customer home, search and Explore Services now open
`/request-service/:service` directly. No saved-property chooser, date picker or
one-time/long-term selector is shown. Existing Manage Properties remains available
for historical account data but is no longer part of new service selection.

The address question requires a typed address plus a confirmed pin through the
existing PropertyMap picker. Its current-location, tile and gesture behavior is
unchanged. If an admin removed the address question, a required system address
step is appended. Contact name/phone/budget remain required, and the separate
Review request → Submit request confirmation remains in place.

New requests use the existing POST /api/bookings contract with the additive fields
`questionnaireOnly: true`, `requestLocation: {address,pin}` and the existing
questionnaire version/answers. The backend validates text and finite coordinate
ranges, and snapshots the address and pin directly in booking.details.property
(id 0 indicates no saved property). It does not create or modify a saved property.
No selected service date is required. A compatibility date timestamp is retained
for the existing model, marked `schedulePending: true`; shared booking labels and
emails say Date to be arranged rather than promising the timestamp as a service date.
Legacy booking requests retain their old property/date contracts and stored data.

Admin shows one **Service requests** menu containing both former unassigned queues,
including existing unassigned jobs. Existing API queue keys and historical booking
types remain for compatibility; the UI no longer asks customers to select them.
Old queue URLs redirect to the combined view. Notification badges and quotation
links resolve there, while assigned jobs continue to appear in Orders. Assignment,
approval/rejection and decline/reassignment rules are unchanged.

No database migration, seed or environment change was needed. No database rows
were manually changed for this feature.

Files:
- backend/project-request.mjs, server.mjs, service-questions.mjs,
  admin-notifications.mjs, booking-emails.mjs
- admin/app/page.js, dashboard.js, quotation-link.mjs, admin-notification-link.mjs,
  admin-notifications.js, request-panel-refresh.js,
  services/[id]/questions/question-editor.js
- lib/core/router/app_router.dart
- lib/features/home/presentation/screens/service_question_wizard.dart,
  customer_inspiration_home.dart, explore_services_screen.dart, marketplace_screens.dart
- backend/service-questions.test.mjs, admin-dashboard.test.mjs,
  admin-notifications.test.mjs; test/customer_inspiration_home_test.dart,
  test/explore_services_test.dart

Checks: backend suite 174 passed / 1 skipped; 9 targeted Flutter tests passed;
new wizard/router analysis clean; admin production build passed. A repository-wide
Node run also encounters an unrelated existing admin/app/map-utils.test.mjs
expectation for retired small/large map filters. Map implementation/tests were left
unchanged as requested. Physical-phone pin selection remains a manual check.

Manual test: restart backend/admin and hot-restart Flutter; tap a service; verify
the questionnaire opens immediately; enter its address and confirm a map pin;
finish the questions and explicitly submit from review; confirm the new request
and older unassigned requests appear under Service requests; send a quotation and
assign a contractor; confirm assigned requests move to Orders and declines return
to Service requests. Check a historical booking still displays its original date.


Remembered location follow-up: authenticated customer GET/POST /api/request-location
reads/writes preferences.details.requestLocation using JSON_MERGE_PATCH, preserving
all existing preference fields. The address step pre-fills the previous address and
pin across all services and offers Use this location / Enter a new location. A valid
address and pin are remembered when Next is clicked, even before final request
submission. If preferences have no location yet, the last owned booking location
can be suggested. Other customers and contractors cannot access this location.
No migration is required. Added backend/request-location.mjs and its tests; updated
the existing wizard, server route and wizard tests. Restart the backend for this API.
