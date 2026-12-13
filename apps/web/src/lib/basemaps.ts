import type { Map as CityMap } from 'maplibre-gl';

export type Basemap = 'light' | 'dark' | 'aerial';
type Aerial = { tiles: string; zoomOffset: number; minzoom: number; maxzoom: number; attribution: string; year: number };

export function tileRequest(aerial?: Aerial) {
    const prefix = aerial?.tiles.split('{z}')[0];
    return (url: string) => {
        if (!prefix || !aerial || !url.startsWith(prefix)) return { url };
        // ArcGIS numbers the first available zoom level zero.
        return { url: prefix + url.slice(prefix.length).replace(/^\d+/, (z) => String(Number(z) + aerial.zoomOffset)) };
    };
}

export function basemaps(map: CityMap, aerial?: Aerial) {
    const layers = map.getStyle().layers;
    const changes: { id: string; property: Parameters<CityMap['getPaintProperty']>[1]; light: ReturnType<CityMap['getPaintProperty']>; dark: string }[] = [];
    for (const { id, type } of layers) {
        function paint(property: Parameters<CityMap['getPaintProperty']>[1], dark: string) {
            changes.push({ id, property, dark, light: map.getPaintProperty(id, property) });
        }
        if (type === 'background') paint('background-color', '#182333');
        if (type === 'fill') paint('fill-color', id === 'water' ? '#081624' : /park|wood/.test(id) ? '#193b38' : '#202e40');
        if (type === 'line') paint('line-color', /casing|tunnel/.test(id) ? '#243143' : '#435268');
        if (type === 'symbol') {
            paint('text-color', '#dfebf5');
            paint('text-halo-color', '#152336');
        }
    }
    if (aerial) {
        const { tiles, minzoom, maxzoom, attribution } = aerial;
        map.addSource('aerial', { type: 'raster', tiles: [tiles], tileSize: 256, minzoom, maxzoom, attribution });
        map.addLayer({ id: 'aerial', type: 'raster', source: 'aerial', layout: { visibility: 'none' } }, layers.find((l) => l.type === 'symbol')?.id);
    }
    function sky(dark: boolean) {
        const horizon = dark ? '#354c62' : '#edf3f6';
        map.setSky({
            'sky-color': dark ? '#0f1d32' : '#87b8e2',
            'horizon-color': horizon,
            'fog-color': horizon,
            'sky-horizon-blend': 0.45,
            'horizon-fog-blend': 0.04,
        });
    }
    sky(false);
    let current: Basemap = 'light';
    return (next: Basemap) => {
        if (next === current) return;
        if (next === 'dark' || current === 'dark') {
            sky(next === 'dark');
            for (const change of changes) map.setPaintProperty(change.id, change.property, next === 'dark' ? change.dark : change.light);
            map.setPaintProperty('existing', 'fill-extrusion-color', next === 'dark' ? '#687d94' : '#a8b1bc');
        }
        if (aerial) map.setLayoutProperty('aerial', 'visibility', next === 'aerial' ? 'visible' : 'none');
        current = next;
    };
}
