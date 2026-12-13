# Architecture

One static site per city. The browser loads city.json and developments.geojson once, plus the public OpenFreeMap style and vector tiles.

1. Both the Vite build and scripts/ingest.ts use scripts/city.ts. The city directory sets the ID. Coordinates are longitude first.
2. Ingestion downloads a BBBike PBF with curl and checks the timestamp and bounding box. Osmium filters lifecycle tags, construction sites and cranes, then assembles polygon geometry including holes. The importer keeps crane points and polygons for buildings and sites. It skips unclosed building ways and point-only buildings.
3. scripts/classify.ts gives construction precedence over proposals. Each feature keeps its OSM type/id and tags. Heights are metres, or 3.1 m per level plus tagged roof height, or 9 m when unknown. Parts use min_height or building:min_level as their base. The importer replaces the generated GeoJSON only after checking for empty or duplicate output.
4. MapLibre uses one development source with extrusion, fill and circle layers. The height slider applies to buildings. The separate OpenFreeMap building layer excludes matching OSM way IDs (tile ID = way ID × 10). Relations, changed footprints and mismatched snapshot dates can still overlap. Existing building details come from tile attributes only.
5. SvelteKit prerenders the site. Vite copies the configured snapshot and MapLibre worker modules into static assets. Restart after refreshing data. The shared build action runs ingestion before SvelteKit checks because Vite loads the generated GeoJSON. Only a successful main build uploads a Pages artifact. The deployment job alone gets Pages write and OIDC permissions.

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. Extracts via [BBBike](https://download.bbbike.org/osm/bbbike/).

## Basemaps

Light and Dark share the same vector style. Dark changes the paint colours in place. An optional city.json aerial entry adds a dated raster layer below the development features. Set tiles, year, attribution, minzoom, maxzoom and zoomOffset. The offset converts Web Mercator zoom to the provider's tile level. Switching maps keeps the camera, selection and filters. Photographs are flat and the 3D volumes still come from OSM.

On building or building:part polygons, construction=renovation, construction=reconstruction or renovation=yes takes precedence over new construction. Preserve the mapped footprint and use the same height and base calculations. A renovation tag alone does not identify a building.

## Extract cache

The shared action checks the provider's HTTP headers. The cache key includes city ID, extract URL, ETag and Last-Modified when available. Only exact matches reuse a PBF. If both validators are absent the workflow downloads the file without caching it. Every run processes the raw extract again so classifier changes apply immediately.
