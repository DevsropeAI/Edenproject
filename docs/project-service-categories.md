Project service organization
============================

Deploy backend/, shared/, and qualitycopilotwebsite/ together. Flutter apps,
API host configuration, existing project URLs and publication settings are unchanged.
Requires existing migrations 021 (tags) and 026 (list categories). Do not run the
older service-organization-ready/apply.mjs: this replaces that draft workflow.

From /root/Edenproject on the VPS:

    node backend/scripts/organize-project-categories.mjs
    node backend/scripts/organize-project-categories.mjs --apply

First command previews current database data (including unpublished profiles).
Review `unmapped` entries and additions before applying. Apply saves an audit of
previous assignments/lists under backend/private-backups/service-organization.
No projects, photos, old tags, existing service assignments or selected list projects
are removed. Matching existing lists are extended; absent lists are created. Existing
featured selections stay unchanged. Re-running does not duplicate additions.

New/edited projects automatically extend matching service/list assignments in the
same transaction. This is additive: renaming a project never silently removes its
previous memberships. Admin can adjust list selections and Main services manually.
The backfill scans live data, so it also handles previously imported portfolios.

shared/service-taxonomy.mjs is the single rule source. Alias names use one public
catalogue entry; old service URLs permanently redirect to the standard entry.
Stored service IDs are preserved (including customer request/lead references).
Kitchen Design alone never implies remodeling. Suppliers are distinct from installers.
Ambiguous titles or missing services (e.g. insulation/waterproofing) are listed for
review, not forcibly assigned to an unrelated category. Add accurate catalogue
services in Admin and extend the rules after confirming actual work scope.

Public service pages show relevant projects rather than every project by a contractor.
Profiles link service sections to projects; projects link back to service directories.
Filtered professional searches stay noindex with a clean canonical URL. Existing
profile/project canonical URLs remain intact. Indexing and sitemap flags remain OFF.

Before enabling indexing on production:
- Apply the database preview after reviewing ambiguous cases.
- Verify real profiles, images, project links, categories and service areas on HTTPS.
- Confirm SITE_URL is https://qualitymaterials.ca in the website environment.
- Check redirects, canonicals, robots/noindex and sitemap against the deployed build.
- Only then set SEARCH_INDEXING_ENABLED=true and SITEMAP_ENABLED=true, rebuild and
  restart website, and submit sitemap.xml in the verified Google Search Console property.
- Use URL Inspection for representative service/profile/project pages. Rankings,
  indexing timing, snippets and search result placement cannot be guaranteed.

Do not create city pages for unconfirmed coverage, keyword-stuff titles/tags,
invent reviews, or make duplicate profile pages for keyword variations.
