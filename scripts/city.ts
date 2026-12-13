import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

function point(value: unknown): asserts value is [number, number] {
    assert(
        Array.isArray(value) && value.length === 2 && value.every(Number.isFinite) && Math.abs(value[0]) <= 180 && Math.abs(value[1]) <= 90,
        'Invalid longitude/latitude',
    );
}

export function loadCity(root: string, requested?: string) {
    const name = requested || readdirSync(root, { withFileTypes: true }).find((entry) => entry.isDirectory())?.name;
    assert(name && /^[a-z0-9-]+$/.test(name), 'Invalid city');
    const path = `${root}/${name}/city.json`;
    const city = JSON.parse(readFileSync(path, 'utf8'));
    assert.equal(city.id, name);
    for (const field of ['name', 'region']) assert(typeof city[field] === 'string' && city[field].trim(), field);
    assert(Array.isArray(city.locales) && city.locales.length && city.locales.every((locale: unknown) => typeof locale === 'string' && locale.length));
    assert.equal(Intl.getCanonicalLocales(city.locales).length, city.locales.length);
    for (const field of ['style', 'tiles', 'extract']) assert.equal(new URL(city[field]).protocol, 'https:');
    for (const field of ['zoom', 'pitch', 'bearing']) assert(Number.isFinite(city[field]), field);
    assert(city.zoom >= 0 && city.zoom <= 24 && city.pitch >= 0 && city.pitch <= 85);
    point(city.center);
    assert(Array.isArray(city.bounds) && city.bounds.length === 2);
    const [sw, ne] = city.bounds;
    point(sw);
    point(ne);
    for (const i of [0, 1]) assert(sw[i] < ne[i] && sw[i] <= city.center[i] && city.center[i] <= ne[i], 'Check bounds and centre');
    if (city.aerial) {
        const { year, tiles, minzoom, maxzoom, zoomOffset, attribution } = city.aerial;
        assert(new URL(tiles).protocol === 'https:' && ['{z}', '{x}', '{y}'].every((token) => tiles.includes(token)));
        assert([year, minzoom, maxzoom, zoomOffset].every(Number.isInteger) && minzoom + zoomOffset >= 0 && maxzoom >= minzoom);
        assert(typeof attribution === 'string' && attribution.trim());
    }
    return city;
}
