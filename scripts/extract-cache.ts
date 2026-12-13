import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { loadCity } from './city.ts';

const { id, extract } = loadCity('cities', process.env.CITY);
const headers = execFileSync('curl', ['--retry', '3', '--max-time', '30', '-fsSIL', extract], { encoding: 'utf8' });
const response =
    headers
        .trim()
        .split(/\r?\n\r?\n/)
        .at(-1) ?? '';
const validators = response
    .split(/\r?\n/)
    .filter((line) => /^(etag|last-modified):/i.test(line))
    .sort();
const version = createHash('sha256')
    .update(JSON.stringify([extract, validators]))
    .digest('hex');
console.log(`path=data/${id}.pbf`);
console.log(`key=osm-v1-${id}-${version}`);
// Without a reliable version, fetch fresh data and skip caching.
console.log(`cacheable=${validators.length > 0}`);
