# Search visibility for existing professional profiles

Sitemaps are OFF by default until the domain move. Both sitemap endpoints return 404 and robots.txt omits the sitemap declaration. After moving, set `SITE_URL=https://your-new-domain.com` and `SITEMAP_ENABLED=true` in the website environment, rebuild/restart, then submit the new sitemap in Search Console. Disabling a sitemap does not block normal crawling/indexing of public pages.

Keep the existing Admin-created profile at `/<business-slug>`. Assign catalogue services to the subcontractor and publish its profile. Assigned services appear as readable content, in the profile metadata and in its business/service structured data. Service-directory results link to the existing profile at `/<business-slug>#service-<id>`. These are sections of the same page, not additional indexable pages. Unpublished profiles remain unavailable. Existing old-slug redirects and canonical profile URLs are preserved.

Within Services Provided, each assigned service links to relevant existing project pages. Matching uses service words in project names/tags or a list category whose name exactly matches the service title. For example, tag snow work `Snow Removal` or create `Snow Removal Services` and select its projects. The full portfolio still shows all projects. Existing contact and questionnaire flows are unchanged.

Set `SITE_URL=https://qualitycopilot.ca` on the website (the default; use the actual public origin on another deployment). `/sitemap.xml` includes existing published profiles, project pages and service directories only, with at most 5,000 URLs per part. No contractor-service pages or fragment URLs are submitted. Catalogue outages return 503 rather than an empty successful sitemap. Robots.txt advertises the sitemap. No database migration is needed.

After deploying the website, verify the domain in Google Search Console, submit `https://qualitycopilot.ca/sitemap.xml`, and inspect an existing professional profile URL. Public details and photos must be accurate. Google chooses which page, snippet and fragment to display; this code does not force a specific result for a query. No ranking, indexing or rich-result guarantee is made.

Run helper tests with `node --experimental-strip-types --test tests/service-seo.test.mjs` and build the website with `npm run build`.
