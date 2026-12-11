# Project API integration

> **Default source:** projects and categories are now managed in the admin under **Website projects** (`/website-projects`) and read from the Eden backend at `EDEN_API_URL` + `/website-projects`. Photos are served through `/project-photos/<id>` and category images through `/category-images/<id>`. The `PROJECTS_API_URL` feed described below is only used when that variable is set.

Set `PROJECTS_API_URL` in `.env.local` to your backend's **published projects** endpoint, then restart Next.js. Without this setting, the existing illustrative records are used. No upload API, admin screen, database, or backend credentials are implemented.

The server fetches fresh data on each request. The homepage, project collections, category results, detail pages, navigation dropdown, and before/after sliders all read the same source in `lib/project-source.ts`. New project IDs work without rebuilding. An empty response displays empty states. API failures surface as errors; the site does not silently replace live content with sample records.

Return either a project array or `{ "projects": [...] }`. Example:

```json
{
  "projects": [
    {
      "id": "family-home",
      "title": "Family Home",
      "category": "exteriors",
      "type": "Residential",
      "image": "https://your-cdn.example/home/cover.webp",
      "description": "A bright family home with natural materials.",
      "location": "Lahore",
      "designer": "Your Studio",
      "style": "Contemporary",
      "gallery": [
        {
          "id": "exterior",
          "src": "https://your-cdn.example/home/exterior.webp",
          "alt": "Street view of the family home",
          "caption": "The completed exterior"
        },
        {
          "id": "living-room",
          "src": "https://your-cdn.example/home/living.webp",
          "alt": "Living room with garden views",
          "caption": "Open living space"
        }
      ],
      "comparisons": [
        {
          "id": "living-renovation",
          "title": "Living room renovation",
          "before": {
            "id": "living-before",
            "src": "https://your-cdn.example/home/living-before.webp",
            "alt": "Living room before renovation"
          },
          "after": {
            "id": "living-after",
            "src": "https://your-cdn.example/home/living-after.webp",
            "alt": "Living room after renovation"
          }
        }
      ]
    }
  ]
}
```

`gallery` and `comparisons` accept any number of entries, with no UI cap. A missing/empty gallery uses the cover image. A single photo hides unnecessary carousel controls. With more than four photos, the thumbnail row includes a See All tile that opens every photo in the fullscreen viewer. Every comparison contains a matched before and after photo. Comparison arrows change the pair; the drag handle compares that pair.

For compatibility, gallery entries and before/after images can also be plain URL strings. Legacy top-level `before` and `after` are normalized into one comparison if `comparisons` is absent. The cover `image` can be omitted when the gallery has a first photo. Optional metadata is hidden when absent. `id` values must be unique across projects and should be stable URL slugs. Image URLs accept root-relative paths and HTTP(S) URLs.

The Projects dropdown groups actual published projects by `type`; no project titles are hardcoded into the menu. Existing category IDs are `kitchens`, `bathrooms`, `living-rooms`, `bedrooms`, `outdoor`, `renovation`, `interiors`, `exteriors`. The category catalog, training content, services, and forms still use the original local prototype data and can be connected separately when their backend endpoints exist.

Uploaded files should be stored by your backend and returned as public/CDN URLs. File storage, authentication, permissions, upload validation, and publishing workflows belong in that backend. Keep private credentials on the server; `PROJECTS_API_URL` is not a `NEXT_PUBLIC_` setting.
