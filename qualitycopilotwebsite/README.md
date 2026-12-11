# HomeDesignHub — Next.js

The complete HTML prototype converted to a Next.js App Router website with React and TypeScript. The original source remains in `HomeDesignHub-HTML/` for reference.

## Run locally

```sh
npm install
npm run dev
```

Open http://localhost:3000.

```sh
npm run build
npm start
npm run typecheck
```

Browser checks (uses installed Google Chrome; build the app first):

```sh
npm run test:e2e
```

If your machine's global npm cache points to an unavailable drive, use `npm install --cache .npm-cache`.

## Structure

- `app/`: real routes, shared layout, metadata, original responsive CSS, and not-found page.
- `components/`: shared design components and React interactions.
- `lib/data.ts`: original, illustrative project, category, course, service, and hero data.
- `public/images/`: all original WebP images.

Routes: `/`, `/categories`, `/categories/[slug]`, `/projects`, `/projects/[slug]`, `/before-after`, `/training`, `/training/[slug]`, `/franchise`, `/professionals`, `/signin`, `/join`, `/apply/training`, and `/apply/franchise`.

Project search uses `/projects?q=...&category=...`. Filters, saved ideas (local storage), mobile menu, hero and project carousels, photo galleries, comparison sliders, and the How It Works dialog use React state. Shared navigation uses Next.js Link. Unknown pages and unpublished detail records return a 404.

Projects support multi-photo cards, paged featured collections, a dropdown grouped by project type, detail galleries with thumbnails and fullscreen viewing, and multiple before/after pairs. Set `PROJECTS_API_URL` to use your future backend; see [the project API contract](docs/project-api.md) and `.env.example`. Local multi-photo examples remain illustrative compositions made from the supplied images.

The original Google Fonts CSS import and font fallback are preserved. All photographs are local. Sample content and demo forms have the same limitations as the prototype: no backend, authentication, enrollment, payment, certification, or franchise application processing is implemented. Professional profiles are empty until real records are connected. No form data is sent or saved.
