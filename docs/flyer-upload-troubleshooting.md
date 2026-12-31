Flyer upload and gallery
========================

Images now use browser compression before sending (WebP, flyer longest side up to
2400px, target <=650 KB; logo 1200px/250 KB). The authenticated Admin upload route
decodes and optimizes again with sharp, strips metadata and stores the result through
the existing backend API. No API key or new backend dependency is required.
Existing saved files are preserved. PDFs are not compressed and remain up to 10 MB.

The previous generic 'unexpected response' was a Server Action transport error;
the screenshot alone does not establish whether Nginx, deployment mismatch or
the Admin server rejected it. New uploads use a JSON route with explicit HTTP
status messages, avoiding the Server Action response protocol for file uploads.

Deploy Admin changes and run `npm run build` in admin, then restart the existing
Admin PM2 process. Do not rebuild the public website or change its indexing flags
for this fix. Check `pm2 list` for the actual Admin process name.

For PDFs/larger requests, the Nginx server block serving admin.qualitycopilot.ca
must contain `client_max_body_size 20m;`. This must be on the ADMIN domain, not only
qualitymaterials.ca. Validate `nginx -t` before reloading. A 413 error now explains
this requirement. If uploads still fail, inspect the Admin PM2 logs and browser
Network response for POST /branding/upload; do not expose secrets in screenshots.

Uploaded files appear immediately in the gallery after server confirmation. Flyers
remain Draft until Publish. Image thumbnails open an accessible large modal (Esc
closes it); PDF cards offer a download/open link. Existing records are never deleted.
