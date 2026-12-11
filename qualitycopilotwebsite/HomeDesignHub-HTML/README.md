# HomeDesignHub — HTML prototype

Open `index.html` in Chrome after extracting this folder. No build step or npm installation is required. All photographs are local; the Plus Jakarta Sans font is loaded from Google Fonts when online, with Arial fallback.

## Files
- index.html: shell, navigation, footer, main mount
- styles.css: complete responsive design system
- data.js: clearly marked sample data (categories, projects, services, courses, hero slides)
- app.js: page rendering and interactions
- assets/: WebP images. Hero is a standalone generated architectural image. Other photos are illustrative crops from the approved mockup, with possible minor embedded UI artifacts; replace them with actual uploaded photographs.

## Pages
Home, all categories, category projects, project search, project details, before/after, training, course detail, franchise, professional directory, sign in/join, and interest forms. Hash navigation allows direct local opening. The project filters, search, hero carousel, photo carousel, comparison slider, and local favorites work without a backend. Forms are demonstration-only; they do not submit or store data. No authentication, enrollment, payment, admin API, or actual certification/franchise workflow is implemented.

## Next.js conversion
Use App Router with shared Header/Footer in app/layout.tsx. Convert the app.js templates into React components and map hashes to routes (/projects, /categories, /categories/[slug], /projects/[slug], /before-after, /training, /training/[slug], /franchise, /professionals). Move assets into public/images. Use next/font/google for Plus Jakarta Sans. Keep CSS tokens and component styles. Replace sample data.js arrays with your actual admin APIs. Use dynamic published category and service data; projects should support image galleries, category, title, project type, description, and optional before/after image pair. Connect forms to your existing auth/application APIs. Remove sample data and claims before production. Keep user-generated data escaped and validate uploads server-side.

The design follows the user's approved white/green homepage and the latest landscape-header reference: standalone floating rounded white navbar, dark natural hero image overlay, floating project preview, prominent CTAs, search, projects first, categories next, training and franchise afterward. The exact source design is not an editable Figma file; sizing and colors are close implementation choices rather than pixel-identical measurements.
