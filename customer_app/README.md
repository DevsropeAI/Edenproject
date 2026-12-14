# Quality Copilot customer app

This is a self-contained Flutter customer application. It has its own `lib`, `assets`, `shared`, `web`, package manifest and lockfile. It does not depend on the parent Flutter package. The existing combined app is unchanged as an entry point and still contains its customer screens.

## Behaviour

- Visitors open Home without signing in. Home, Ideas, Stories, published photo posts and the service catalogue are public.
- Home shows backend-managed service cards under **Find services**, followed by a vertical project feed with swipeable photos, photo counts, dots, captions and project detail links. Service cards open the existing request form (login first for guests). The individual **Pros** shortcut stays hidden behind `_showProfessionals = false`; service ordering is enabled separately. The catalogue remains session-cached and refreshes manually.
- Ideas shows the existing admin project categories in a photo grid. Opening a category shows its projects as photo posts, with subcategory filters when configured. It reuses the same public `/website-projects` catalogue and uploaded photos; no duplicate upload or new API is required. Category images use the admin thumbnail, falling back to the first published project photo.
- View project keeps its slider and adds a lazily loaded vertical gallery of every photo. Gallery images retain their original proportions without cropping. Tap a picture for a full-screen canvas with pinch/wheel zoom, panning, reset, previous/next and close controls. Existing Home/Ideas sliders, uploads and ordering are unchanged.
- Upload projects and all their photos in admin **Website Projects**, assign a category, then publish. Drafts are excluded by the backend. The website's project pages and slugs are unchanged. Existing standalone Photo posts and Blogs uploaders remain under `/content/ideas` and `/content/blogs`; Stories still reads published blogs.
- The customer discovery screen uses a white theme. Public services, inspiration and projects stay cached during the current app session; the old 30-second catalogue polling is removed here. Pull to refresh Home (or reload the app) to see newly published changes. Order/quote validation still uses the existing backend flow.
- Selecting a service opens login for guests. The intended service is retained and opens the original customer request form after authentication. Signup is available from login. The request wizard, questionnaire, attachments, location selection, booking submission and quotation flows are preserved.
- Saved ideas, notifications, profile and orders require a customer account. Contractors continue to use the original app.
- Login and signup include explicit Back controls (with a public Home fallback for direct links). Successful login explicitly replaces the login stack with the requested customer page; it does not rely only on a router refresh when login was pushed over Home. Regression tests cover the asynchronous login flow, intended destination and back navigation.
- Home navigation is Home / Notifications / Ideabooks / Profile. Signed-in users can open orders from the Home toolbar.

Only this folder needs to be copied to another machine to build the customer web application. Future fixes to duplicated shared screens must be ported deliberately between the two apps; do not overwrite the customer router or discovery screen with the original app versions.

## Build and deploy

Use a compatible Flutter SDK (see the Dart SDK constraint in `pubspec.yaml`):

```sh
cd customer_app
flutter pub get
flutter build web --release --dart-define=EDEN_API_URL=https://backend.qualitycopilot.ca/api
node scripts/compress-web.mjs
```

Deploy **the contents of `customer_app/build/web`** to the customer site's static document root on the VPS. It is a static Flutter web application; no Node server is required for this folder. Serve it over HTTPS. For nginx:

```nginx
location / {
    try_files $uri $uri/ /index.html;
}
location = /index.html {
    add_header Cache-Control "no-cache";
}
```

For smaller first downloads, enable gzip for JavaScript and WebAssembly; see `deploy/nginx-web.conf.example`. The compression script creates adjacent `.gz` files; nginx can serve them with `gzip_static on` if that module is installed, or compress dynamically with `gzip on`. Upload the whole release, including generated compressed files. Check the nginx configuration before reloading it. The cache rules revalidate unversioned files, avoiding stale releases. These hosting settings and the HTML startup screen do not affect Android/iOS builds.

The same gzip settings work for the original contractor web app. Both HTML entrypoints now defer the Maps setup scripts, preconnect to the default API/renderer origins, and display an immediate white loading state until Flutter renders. Flutter still needs to download and initialize its engine on a first visit; an instant startup is not guaranteed. No renderer or native app behaviour was changed.

Deploy the backend changes in this repository too: published `GET /api/home-content` and `GET /api/home-content/:id` now work without a session. Unpublished content and saved items remain protected. Existing home-content database migration 008 must already be installed; this change adds no migration. Publish real photos, stories and service images through the existing admin content controls.

Add the exact new customer website origin to the backend `EDEN_ORIGINS` setting, keeping existing origins, e.g. `https://app.qualitycopilot.ca,https://customers.qualitycopilot.ca` if that is the hostname you choose. Restart the backend after changing environment variables.

If using the existing Google Maps integration, configure the customer hostname in the browser Maps key's allowed referrers and set up `web/google_maps_config.js` as for the original app. Do not commit private credentials. The web manifest has a distinct customer app name.

## Contractor task update (original app)

The original app now groups customer, property, scope and photo details into separate cards. Tasks show a local deadline, overdue/completed state, phase and instructions. Contractors can mark their own current project tasks complete; task creation, scheduling, reassignment, project stages and estimates remain admin-controlled.

Deploy the backend and rebuild the original Flutter app for that update. The completion API uses a transaction and verifies both project assignment and task ownership. It preserves deadlines and records completion time and actor. Admin operations read the same record and see the completed status on refresh.
