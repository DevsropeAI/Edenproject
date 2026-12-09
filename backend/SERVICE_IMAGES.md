# Service catalog pictures

No database migration is needed. The existing `services.image_url` column stores
the image path. Existing service prices and booking totals are retained. The admin
form no longer requests a price. New services receive an internal CAD 1.00 legacy
default for the existing non-null price column; customer-budget booking does not
use this default. Existing API callers can still supply a price explicitly.

Admin-only `POST /api/admin/service-images` accepts JSON `{image: base64}`.
JPEG, PNG and WebP are validated using the existing image validator (2 MB max).
`GET /api/service-images/<sha256>.<extension>` serves catalog pictures publicly.
These are public service pictures, never contractor documents or property photos.

Uploads are saved to `backend/data/service-images/`. This directory must be writable
and persistent on the backend server, included in file backups, and kept across
deployments. A database backup alone does not contain these files. Relative image
paths are resolved against the configured backend URL by Flutter and admin.

Deploy backend, admin, and the rebuilt Flutter web app together. No new environment
variable is required. Keep the existing backend URL configuration in both apps.

Manual checks: create a service with a picture/category; confirm it appears in the
customer home category and search; book it; replace its picture without changing
the name; save with no picture selected to retain it; deactivate to hide it; check
360px mobile and wide desktop views. Invalid formats and files over 2 MB must fail.
