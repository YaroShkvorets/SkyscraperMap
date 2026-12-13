import { copyFileSync, mkdirSync } from 'node:fs';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

import { loadCity } from '../../scripts/city.ts';

const cities = '../../cities';
const id = loadCity(cities, process.env.CITY).id;
mkdirSync('static', { recursive: true });
for (const file of ['maplibre-gl-worker.mjs', 'maplibre-gl-shared.mjs']) copyFileSync(`node_modules/maplibre-gl/dist/${file}`, `static/${file}`);
for (const file of ['city.json', 'developments.geojson']) copyFileSync(`${cities}/${id}/${file}`, `static/${file}`);
export default defineConfig({
    plugins: [sveltekit({ adapter: adapter(), paths: { base: (process.env.BASE_PATH || '') as '' | `/${string}` } })],
    server: { host: '127.0.0.1' },
});
