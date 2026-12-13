import { readdirSync } from 'node:fs';
import { loadCity } from './city.ts';

const names = readdirSync('cities', { withFileTypes: true }).filter((d) => d.isDirectory());
if (!names.length) throw Error('Missing cities');
for (const { name } of names) console.log(loadCity('cities', name).region);
