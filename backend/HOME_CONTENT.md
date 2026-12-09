# Customer home, photo posts, stories and saved ideas

`/customer-home` now opens the separate inspiration home. `/explore-services`
remains the flat service gallery; `/customer-overview` remains available. Existing
service booking, property selection, questionnaires and admin assignment are reused.
The existing white/green/yellow theme and customer navigation are retained. There
are no Ideas/Pros/Stories/Discussions shortcut icons.

Customer home contains service search, Find Professionals service cards, photo
collections with swipe/count/dots/captions and photo hearts, and story cards. Search
and See all open `/service-search`, whose results enter the existing booking flow.
Stories open `/home-post/:id` and show text with images between paragraphs. The
heart in the home header opens `/saved-ideas`. Saves are persisted per customer;
photo saves use stable photo IDs, while story hearts save the article as a whole.

Admin dashboard navigation adds separate **Home photo posts** and **Home blogs**
panels at `/content/ideas` and `/content/blogs`. Each has a separate create/edit page.
Editors support heading, caption, publication state, display order and photo
uploads. Blogs have cover images and ordered paragraph/image blocks. Drafts are
hidden; unpublishing also hides the item from customer saved lists. Image uploads
reuse the existing validated 2 MB JPEG/PNG/WebP storage, not a new upload system.
Keep `backend/data/service-images/` persistent and include it in file backups.

Migration and configuration:
- New version: `008_home_content`, additive `home_content` / `home_saved_content`.
- Manual command: `node backend/scripts/migrate-home-content.mjs`.
- Migration does not automatically run on startup. No new environment value or
  third-party key is needed. Existing backend URL settings remain in use.
- Original local sample content: `node backend/scripts/seed-home-content.mjs`.
  The seed is local-only and idempotent by kind/title. It adds five collections
  (five blank photo slots each) and three original articles. Photos are explicit
  placeholders; replace them in admin. No Houzz photography/text was copied.

Local database verification, 2026-12-09:
- Fresh backup `backend/data/backups/eden-before-home-content-20261209.sql`:
  4,386,793 bytes, Git ignored and not tracked.
- Dump scanned for USE, CREATE DATABASE and DROP DATABASE directives: none found.
- Restored only into new empty `eden_home_verify_20261209`.
- Exact row counts matched all 29 original tables before/after restore and scratch.
- Scratch migration first applied, second skipped. New table columns verified.
- Applied to local eden only, with original row counts unchanged except expected
  schema_migrations increase from 7 to 8.
- App account SELECT/INSERT checked on both tables in a rolled-back transaction.
- Seed added 8 content rows; no existing service, booking or account was updated.
- Scratch retained. No deployed database, MySQL user or privilege was changed.

Authenticated endpoints:
- Customer GET `/api/home-content`, GET `/api/home-content/:id` (published only).
- Customer GET `/api/home-saved`; POST `/api/home-saved` with contentId, mediaId
  and saved true/false. DELETE is also supported. Ownership uses the session.
- Admin GET/POST `/api/admin/home-content`; GET/POST `/api/admin/home-content/:id`.
  Admin pages and actions check admin authentication. Arbitrary HTML is not accepted;
  article text renders as text and photo URLs are validated.

Files for this feature:
- backend/home-content.mjs, home-content.test.mjs, server.mjs, HOME_CONTENT.md
- backend/migrations/008_home_content.review.sql, migrations/runner.mjs
- backend/scripts/migrate-home-content.mjs, scripts/seed-home-content.mjs
- admin/app/content/[kind]/page.js, content/[kind]/[id]/page.js,
  content/content-editor.js, actions.js, dashboard.js, globals.css
- lib/features/home/presentation/screens/customer_inspiration_home.dart
- lib/core/router/app_router.dart, core/widgets/desktop_workspace.dart
- test/customer_inspiration_home_test.dart

Manual checks: restart backend/admin/Flutter; confirm customer login opens the new
home; search and select a service; swipe photos; save two different photos and a
story; check Saved ideas after signing in again; read article paragraphs and inline
images; upload pictures and publish/unpublish in admin; confirm Explore Services
still works. Test physical mobile browser gestures and desktop layout. Real photos
and final editorial review remain for the client/admin.

Deployment needs the updated backend, admin and rebuilt Flutter together. Run 008
on the target only after its own verified backup and approval; local migrations do
not update the deployed database. The local-only sample seed deliberately refuses
remote databases; production content can be entered through admin.

Validation completed: admin production build passed; Flutter release web build
passed with EDEN_API_URL=https://backend.qualitycopilot.ca/api; new home-screen
analysis found no issues; 6 mobile/desktop home/gallery tests passed; backend suite
passed 173 tests with 1 pre-existing skip. Physical-phone review and final photos
remain for manual testing/content entry. Nothing was deployed or pushed to Git.
