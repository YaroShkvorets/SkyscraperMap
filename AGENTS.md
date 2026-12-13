# SkyscraperMap

Read README.md and docs/{design,architecture,roadmap}.md before changing behaviour. Keep docs, comments and commit messages short. Update the roadmap as work lands.

- Node 26, pnpm 9.15.5, TypeScript throughout. Use apps/* and packages/* workspaces. Use Svelte 5, SvelteKit 3, Vite and MapLibre for the web app. Use #lib/ imports with .ts extensions.
- Follow biome.json and .editorconfig. Use four spaces, single quotes in TypeScript, trailing commas and 160 columns. Hand-format Markdown, Svelte markup and city configs.
- Keep city names, coordinates, bounds and tile URLs in cities/<id>/. Use the same validated city config for ingestion and the web build.
- Maintain Canadian English and Quebec French together in apps/web/src/lib/i18n.ts. Inspect both layouts on desktop and mobile.
- Keep one development source per city. Filter locally. Use MapLibre layers for bulk features. Preserve OSM provenance and visible attribution.
- Run pnpm lint and pnpm check before finishing. Run pnpm build once the app exists. Check visible changes in a browser and test the Pages subpath.
- Never merge or push directly to the default branch without explicit user authorization. Keep deployment separate from local development.
