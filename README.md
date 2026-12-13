# SkyscraperMap

Explore a city's changing skyline using OpenStreetMap. The first city is [Ottawa–Gatineau](cities/ottawa/city.json).

Phase 1 runs locally. Compare Today, In progress and Future at the same viewpoint. Drag to pan, right-drag to rotate and tilt, and click a building for details. See the [coverage report](cities/ottawa/coverage.md) for height estimates.

- [Roadmap](docs/roadmap.md) tracks the remaining work.
- [Design](docs/design.md) describes the map and its data limits.
- [Architecture](docs/architecture.md) covers ingestion, rendering and GitHub Pages.
- [Repository rules](AGENTS.md) cover contributions.

Use Node 26, pnpm 9.15.5, curl and the Osmium CLI (osmium-tool).

```sh
pnpm install --frozen-lockfile
pnpm ingest ottawa
pnpm test
pnpm check
pnpm lint
pnpm dev
```

Run `pnpm ingest ottawa --cached` to reuse the downloaded PBF. Restart the server after refreshing. Run `BASE_PATH=/SkyscraperMap pnpm build` for a Pages artifact in apps/web/build. Publishing is separate.

Set CITY to select the same city for import and build. To start another city, copy the example directory, change the ID to match the new directory name, update the region, camera, BBBike extract URL and exact extract bounds, and run the checks. Coordinates use longitude first.
