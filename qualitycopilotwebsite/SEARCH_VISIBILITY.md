# Search visibility for existing professional profiles

## Temporary indexing pause

Public search indexing is OFF by default during CRM setup. Until `SEARCH_INDEXING_ENABLED=true`, all website responses carry `X-Robots-Tag: noindex, noimageindex` and pages inherit matching robots metadata. Sitemap output is also disabled even if its separate flag is set. Visitors and Admin uploads continue normally. This is a crawler directive, not authentication; already indexed pages need to be recrawled before removal. Do not block all crawling in robots.txt, since crawlers must read the noindex signal.

The selected public domain is now `qualitymaterials.ca`. Set `SITE_URL=https://qualitymaterials.ca` with both flags `false` during connection/setup; see [domain move instructions](deploy/DOMAIN_MOVE.md). Only when ready for search indexing, explicitly set `SEARCH_INDEXING_ENABLED=true` and `SITEMAP_ENABLED=true`, rebuild/restart, and verify headers and metadata before submitting the sitemap. These settings affect this public website only, not separate Admin, customer or subcontractor app deployments.

Sitemaps remain OFF during setup. Both sitemap endpoints return 404 and robots.txt omits the sitemap declaration. Enabling a sitemap later requires both indexing and sitemap flags. A sitemap switch alone does not block normal crawling/indexing; the separate noindex policy does that.

Keep the existing Admin-created profile at `/<business-slug>`. Assign catalogue services to the subcontractor and publish its profile. Assigned services appear as readable content, in the profile metadata and in its business/service structured data. Service-directory results link to the existing profile at `/<business-slug>#service-<id>`. These are sections of the same page, not additional indexable pages. Unpublished profiles remain unavailable. Existing old-slug redirects and canonical profile URLs are preserved.

Within Services Provided, each assigned service links to relevant existing project pages. Matching uses service words in project names/tags or a list category whose name exactly matches the service title. For example, tag snow work `Snow Removal` or create `Snow Removal Services` and select its projects. The full portfolio still shows all projects. Existing contact and questionnaire flows are unchanged.

Set `SITE_URL=https://qualitymaterials.ca` on the website (the default; use the actual public origin on another deployment). When enabled, `/sitemap.xml` includes existing published profiles, project pages and service directories only, with at most 5,000 URLs per part. No contractor-service pages or fragment URLs are submitted. Catalogue outages return 503 rather than an empty successful sitemap. Robots.txt advertises the sitemap only when enabled. No database migration is needed.

After launching search indexing, verify the domain in Google Search Console, submit `https://qualitymaterials.ca/sitemap.xml`, and inspect an existing professional profile URL. Public details and photos must be accurate. Google chooses which page, snippet and fragment to display; this code does not force a specific result for a query. No ranking, indexing or rich-result guarantee is made.

Run helper tests with `node --experimental-strip-types --test tests/service-seo.test.mjs` and build the website with `npm run build`.
