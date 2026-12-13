# SkyscraperMap

Explore a city's changing skyline using OpenStreetMap. The first city is [Ottawa–Gatineau](cities/ottawa/city.json).

Phase 1 runs locally. Compare Today, In progress and Future at the same viewpoint. Drag to pan, hold Cmd or Ctrl while dragging with the left mouse button to rotate and tilt (right-drag also works), and click a building for details. Drag upward to tilt as far as 89° and zoom in to lower the camera. Copy the URL after a move to share the camera view. The fragment stores zoom, latitude, longitude, bearing and pitch. Reset view restores the city default. See the [coverage report](cities/ottawa/coverage.md) for height estimates.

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

## GitHub Pages

Choose **GitHub Actions** under Settings → Pages. The optional repository variable `CITY` selects a city directory. Without it the first city directory is used.

- [CI](.github/workflows/ci.yml) checks pull requests, including an OSM import using the current extract and a build under the repository path.
- [Deploy](.github/workflows/deploy.yml) runs on pushes to main, daily at 08:17 UTC, or from Actions → Deploy → Run workflow on main. It uses the base path reported by Pages.
- Both use the [shared build](.github/actions/build-site/action.yml). A failed import or build stops publication and leaves the previous site in place. Rerun a failed job after a temporary download outage.

Only apps/web/build is published. Actions caches the raw PBF by upstream version and regenerates GeoJSON on each run. Generated snapshots stay out of Git.
