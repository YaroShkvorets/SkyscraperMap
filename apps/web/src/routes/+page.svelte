<script lang="ts">
    import type { Map as CityMap } from 'maplibre-gl';
    import { onMount } from 'svelte';
    import { type Basemap, basemaps, tileRequest } from '#lib/basemaps.ts';
    import { i18n } from '#lib/i18n.ts';

    let switchBase: ((next: Basemap) => void) | undefined = $state();
    let background = $state<Basemap>('light');
    let aerialYear = $state<number>();
    const base = '.';
    let minimum = $state(0);
    let omitted: number[] = [];
    const stages = ['today', 'building', 'future'] as const;
    let stageChoice = $state<(typeof stages)[number] | undefined>('future');
    function preset(stage: (typeof stages)[number]) {
        stageChoice = stage;
        const active = stage !== 'today';
        visible = { existing: true, construction: active, proposed: stage === 'future', site: active, crane: active };
        filter();
    }

    import 'maplibre-gl/dist/maplibre-gl.css';

    const colors = { existing: '#a8b1bc', construction: '#f47b27', proposed: '#4276eb', site: '#c49734', crane: '#ffc327' };
    type Key = keyof typeof colors;
    type Info = { status: Key; osm: string; height?: number; source?: string; tags: Record<string, string> };
    const keys = Object.keys(colors) as Key[];
    const layers = { existing: 'existing', construction: 'volumes', proposed: 'volumes', site: 'sites', crane: 'cranes' };
    let visible = $state<Record<Key, boolean>>({ existing: true, construction: true, proposed: true, site: true, crane: true });
    let lang = $state<'en' | 'fr'>('en');
    let t = $derived(i18n[lang]);
    let region = $state(''),
        date = $state(''),
        message = $state<'loading' | 'error' | ''>('loading');
    let selected = $state<Info>();
    let container: HTMLDivElement;
    let map: CityMap;
    let reset = () => {};
    function filter() {
        for (const key of keys)
            if (map?.getLayer(layers[key]) && layers[key] !== 'volumes') map.setLayoutProperty(layers[key], 'visibility', visible[key] ? 'visible' : 'none');
        if (map?.getLayer('existing'))
            map.setFilter('existing', [
                'all',
                ['!=', ['get', 'hide_3d'], true],
                ['>=', ['get', 'render_height'], minimum],
                ['!', ['in', ['id'], ['literal', omitted]]],
            ]);
        if (map?.getLayer('volumes'))
            map.setFilter('volumes', [
                'all',
                ['>=', ['get', 'height'], minimum],
                ['in', ['get', 'status'], ['literal', ['construction', 'proposed'].filter((k) => visible[k as Key])]],
            ]);
        selected = undefined;
    }
    onMount(() => {
        let gone = false;
        async function start() {
            const [gl, city, data] = await Promise.all([
                import('maplibre-gl'),
                fetch(`${base}/city.json`).then((r) => r.json()),
                fetch(`${base}/developments.geojson`).then((r) => r.json()),
            ]);
            if (gone) return;
            // OpenFreeMap encodes an OSM way as ten times its ID. Exclude it even when a category is hidden.
            omitted = data.features
                .filter(({ properties: p }: { properties: Info }) => p.height && p.osm.startsWith('way/'))
                .map(({ properties: p }: { properties: Info }) => Number(p.osm.slice(4)) * 10);
            region = city.region;
            date = data.date.slice(0, 10);
            const { center, zoom, pitch, bearing } = city;
            const camera = { center, zoom, pitch, bearing };
            gl.setWorkerUrl(new URL('./maplibre-gl-worker.mjs', location.href).href);
            map = new gl.Map({ container, transformRequest: tileRequest(city.aerial), style: city.style, ...camera, maxBounds: city.bounds });
            reset = () => {
                map.easeTo(camera);
                selected = undefined;
            };
            map.addControl(new gl.NavigationControl({ visualizePitch: true }), 'bottom-right');
            map.on('error', (e) => {
                console.error(e.error);
                if (!switchBase && !map.isStyleLoaded()) message = 'error';
            });
            map.on('load', () => {
                for (const layer of map.getStyle().layers) {
                    if (layer.type === 'symbol' && /shield|highway-number/i.test(layer.id)) map.setLayerZoomRange(layer.id, layer.minzoom ?? 0, 14);
                    if ('source-layer' in layer && layer['source-layer'] === 'building') map.setLayoutProperty(layer.id, 'visibility', 'none');
                }
                aerialYear = city.aerial?.year;
                switchBase = basemaps(map, city.aerial);
                const label = map.getStyle().layers.find((l) => l.type === 'symbol')?.id;
                map.addSource('buildings', { type: 'vector', url: city.tiles });
                map.addSource('development', {
                    type: 'geojson',
                    data,
                    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · BBBike',
                });
                map.addLayer(
                    {
                        id: 'sites',
                        source: 'development',
                        type: 'fill',
                        filter: ['==', 'status', 'site'],
                        paint: { 'fill-color': colors.site, 'fill-opacity': 0.32, 'fill-outline-color': colors.site },
                    },
                    label,
                );
                map.addLayer(
                    {
                        id: 'existing',
                        source: 'buildings',
                        'source-layer': 'building',
                        type: 'fill-extrusion',
                        minzoom: 14,
                        filter: ['!=', ['get', 'hide_3d'], true],
                        paint: {
                            'fill-extrusion-color': colors.existing,
                            'fill-extrusion-height': ['get', 'render_height'],
                            'fill-extrusion-base': ['get', 'render_min_height'],
                        },
                    },
                    label,
                );
                map.addLayer(
                    {
                        id: 'volumes',
                        source: 'development',
                        type: 'fill-extrusion',
                        paint: {
                            'fill-extrusion-color': ['match', ['get', 'status'], 'construction', colors.construction, colors.proposed],
                            'fill-extrusion-height': ['get', 'height'],
                            'fill-extrusion-base': ['get', 'base'],
                        },
                    },
                    label,
                );
                map.addLayer({
                    id: 'cranes',
                    source: 'development',
                    type: 'circle',
                    filter: ['==', 'status', 'crane'],
                    paint: { 'circle-radius': 6, 'circle-color': colors.crane, 'circle-stroke-color': '#453716', 'circle-stroke-width': 2 },
                });
                filter();
                message = '';
                map.on('click', (e) => {
                    const hits = map.queryRenderedFeatures(e.point, { layers: ['volumes', 'sites', 'cranes', 'existing'] });
                    const hit = hits.find((h) => h.layer.id === 'cranes') ?? hits.find((h) => h.layer.id === 'volumes') ?? hits[0];
                    const p = hit?.properties;
                    selected = !p
                        ? undefined
                        : hit.layer.id === 'existing'
                          ? { status: 'existing', osm: '', tags: p, height: p.render_height, source: 'tiles' }
                          : data.features.find((f: { properties: Info }) => f.properties.osm === p.osm)?.properties;
                });
            });
        }
        start().catch((e) => {
            console.error(e);
            message = 'error';
        });
        return () => {
            gone = true;
            map?.remove();
        };
    });
</script>
<svelte:head><title>{region} · SkyscraperMap</title></svelte:head>
<div class="map" bind:this={container} role="region" aria-label={t.map}></div>
<header>
    <div class="row"><strong>{region || 'SkyscraperMap'}</strong><button onclick={()=>{lang=lang==='en'?'fr':'en';document.documentElement.lang=lang+'-CA'}}>{t.language}</button></div>
    <label class="row base">{t.basemap}
        <select disabled={!switchBase} value={background} onchange={(e)=>{background=e.currentTarget.value as Basemap; switchBase?.(background)}}>
            <option value="light">{t.light}</option>
            <option value="dark">{t.dark}</option>
            {#if aerialYear}<option value="aerial">{t.aerial} · {aerialYear}</option>{/if}
        </select>
    </label>
    <nav aria-label={t.title}>
        {#each stages as stage}
            <button aria-pressed={stageChoice===stage} onclick={()=>preset(stage)}>{t[stage]}</button>
        {/each}
    </nav>
    <div class="filters">
        {#each keys as key}
            <button aria-pressed={visible[key]} onclick={()=>{stageChoice=undefined;visible[key]=!visible[key];filter()}}><i style:background={colors[key]}></i>{t[key]}</button>
        {/each}
    </div>
    <label class="row">{t.minimum}<input type="range" min="0" max="150" step="5" value={minimum} oninput={(e)=>{minimum=Number(e.currentTarget.value);filter()}} />{minimum} m</label>
    <div class="row"><small>OSM · {date}</small><button onclick={()=>reset()}>↺ {t.reset}</button></div>
</header>
{#if message}<output>{t[message]}</output>{/if}
{#if selected}
    {@const tags=selected.tags}
    <aside>
        <div class="row"><b>{t[selected.status]}</b><button aria-label={t.close} onclick={()=>selected=undefined}>✕</button></div>
        <h2>{tags.name || [tags['addr:housenumber'],tags['addr:street']].filter(Boolean).join(' ') || selected.osm || t.details}</h2>
        {#if selected.height}<p>{selected.height.toFixed(1)} m {selected.source==='height'?'':'· '+(selected.source==='fallback'?t.fallback:selected.source==='levels'?t.fromLevels:t.estimate)}</p>{/if}
        {#if tags['building:levels']}<p>{t.levels} · {tags['building:levels']}</p>{/if}
        {#if selected.osm}<a href={'https://www.openstreetmap.org/'+selected.osm} target="_blank" rel="noreferrer">{t.source} ↗</a>{/if}
        <details><summary>{selected.osm?t.tags:'OpenFreeMap'}</summary>{#each Object.entries(tags) as [k,v]}<div>{k} = {v}</div>{/each}</details>
    </aside>
{/if}
<style>
.map{position:fixed;inset:0}
header,aside,output{position:fixed;left:16px;background:#fff;color:#19293c;border-radius:15px;padding:14px 18px;box-shadow:0 4px 24px #14294326;font:14px/1.45 system-ui;max-width:calc(100vw - 68px)}
header{top:16px;width:268px}
.row,button{display:flex;align-items:center;justify-content:space-between;gap:9px}
strong{font-size:17px;letter-spacing:-.5px}
button{border:0;background:none;font:inherit;color:inherit;padding:5px 0;cursor:pointer}
button:hover,a{color:#2454af}
.filters{border-block:1px solid #e7ebef;margin:8px 0;padding:7px 0}
i{display:block;width:12px;height:12px;border-radius:3px}
.filters [aria-pressed=false]{opacity:.55;text-decoration:line-through}
small{color:#536679}
.base{margin-top:6px}
select{font:inherit;font-weight:600;background:white;color:inherit;border:1px solid #ccd6df;border-radius:7px;padding:5px 9px;min-width:54%}
nav{display:flex;border-radius:9px;background:#edf2f8;padding:3px;margin-top:10px}
nav button{flex:1;justify-content:center;font-weight:600;font-size:12px;border-radius:7px}
nav button[aria-pressed=true]{background:white;box-shadow:0 1px 4px #14294319;color:#2454af}
nav button:hover,nav button:focus-visible{background:white}
input{min-width:40px;flex:1;width:0;accent-color:#285bba}
label{font-size:12px}
aside{bottom:80px;width:268px;max-height:min(36dvh,calc(100dvh - 470px));overflow:auto;overflow-wrap:anywhere}
h2{margin:4px 0;font-size:18px}
details{margin-top:12px;font-size:12px}
summary{cursor:pointer}
output{top:50%;left:50%;transform:translate(-50%,-50%)}
@media(max-width:640px),(max-height:650px){.filters{display:flex;flex-wrap:wrap;column-gap:14px;margin:3px 0;padding:2px 0}header,aside{font-size:12px;padding:8px 12px}header{width:auto;right:16px;max-width:none}aside{max-width:calc(100vw - 105px);max-height:36dvh}header:has(~ aside){display:none}}
</style>
