import { execFileSync } from 'node:child_process';
import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { loadCity } from './city.ts';
import { classify } from './classify.ts';

const city = loadCity('cities', process.argv.slice(2).find((x) => !x.startsWith('--')) || process.env.CITY);
const id = city.id;
const dir = `cities/${id}`;
mkdirSync('data', { recursive: true });
const input = `data/${id}.pbf`;
if (!process.argv.includes('--cached')) execFileSync('curl', ['-fsSL', '--max-time', '240', city.extract, '-o', `${input}.tmp`]);
const osm = (...args: string[]) => execFileSync('osmium', args, { encoding: 'utf8', maxBuffer: 128 * 1024 * 1024 });
if (!process.argv.includes('--cached')) {
    osm('fileinfo', `${input}.tmp`, '-F', 'pbf');
    renameSync(`${input}.tmp`, input);
}
const date = osm('fileinfo', input, '-g', 'header.option.timestamp').trim();
const box = osm('fileinfo', input, '-g', 'header.boxes').trim();
if (!date || box !== `(${city.bounds.flat().join(',')})`) throw Error(`Check extract timestamp and bounds ${box}`);
osm(
    'tags-filter',
    input,
    'building=construction,proposed',
    'building:part=construction,proposed',
    'construction:building',
    'construction:building:part',
    'proposed:building',
    'proposed:building:part',
    'construction',
    'renovation=yes',
    'proposed',
    'landuse=construction',
    'man_made=crane',
    '-o',
    'data/filtered.pbf',
    '-O',
);
const data = JSON.parse(osm('export', 'data/filtered.pbf', '-a', 'type,id', '--geometry-types=point,polygon', '-f', 'geojson'));
data.features = data.features.flatMap(({ geometry, properties }: (typeof data.features)[number]) => {
    const { '@type': type, '@id': ref, ...tags } = properties;
    const info = classify(tags);
    if (!info || (geometry.type === 'Point' && info.kind !== 'crane')) return [];
    return [{ type: 'Feature', id: `${type}/${ref}`, geometry, properties: { ...info, osm: `${type}/${ref}`, tags } }];
});
if (!data.features.length || new Set(data.features.map((f: { id: string }) => f.id)).size !== data.features.length) throw Error('Empty or duplicate data');
data.date = date;
const file = `${dir}/developments.geojson`;
writeFileSync(`${file}.tmp`, JSON.stringify(data));
renameSync(`${file}.tmp`, file);
console.log(date, box);
type Row = { id: string; properties: { status: string; kind: string; source?: string } };
for (const [key, group] of Object.entries(Object.groupBy(data.features, (f: Row) => f.properties.status))) {
    const rows = group ?? [];
    console.log(
        key,
        rows.length,
        rows.filter((f) => f.properties.kind === 'part').length,
        'parts',
        rows.filter((f) => f.properties.source === 'fallback').length,
        'fallback',
        rows.slice(0, 1).map((f) => f.id),
    );
}
