<script lang="ts">
    import type { Map as CityMap } from 'maplibre-gl';
    import { onMount } from 'svelte';
    import { type Basemap, basemaps, tileRequest } from '#lib/basemaps.ts';
    import { i18n } from '#lib/i18n.ts';

    let switchBase: ((next: Basemap) => void) | undefined = $state();
    let background = $state<Basemap>('light');
    let aerialYear = $state<number>();
    let open = $state(true);
    let counts = $state<Partial<Record<Key, number>>>({ renovation: 0 });
    const modes = ['light', 'dark', 'aerial'] as const;
    const base = '.';
    let minimum = $state(0);
    let omitted: number[] = [];
    const stages = ['today', 'building', 'future'] as const;
    let stageChoice = $state<(typeof stages)[number] | undefined>('future');
    function preset(stage: (typeof stages)[number]) {
        stageChoice = stage;
        const active = stage !== 'today';
        visible = { existing: true, construction: active, renovation: active, proposed: stage === 'future', site: active, crane: active };
        filter();
    }

    import 'maplibre-gl/dist/maplibre-gl.css';

    const colors = { existing: '#a8b1bc', construction: '#f47b27', renovation: '#ab67ef', proposed: '#4276eb', site: '#c49734', crane: '#ffc327' };
    type Key = keyof typeof colors;
    type Info = { status: Key; osm: string; height?: number; source?: string; tags: Record<string, string> };
    const keys = Object.keys(colors) as Key[];
    const layers = { existing: 'existing', construction: 'volumes', renovation: 'volumes', proposed: 'volumes', site: 'sites', crane: 'cranes' };
    let visible = $state<Record<Key, boolean>>({ existing: true, construction: true, renovation: true, proposed: true, site: true, crane: true });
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
        updateVolumes();
        selected = undefined;
    }
    function updateVolumes() {
        if (map?.getLayer('volumes')) {
            const grey = visible.existing && !visible.renovation;
            const statuses = keys.filter((k) => layers[k] === 'volumes' && (visible[k] || (grey && k === 'renovation')));
            map.setPaintProperty('volumes', 'fill-extrusion-color', [
                'match',
                ['get', 'status'],
                'construction',
                colors.construction,
                'renovation',
                grey ? String(map.getPaintProperty('existing', 'fill-extrusion-color') ?? colors.existing) : colors.renovation,
                colors.proposed,
            ]);
            map.setFilter('volumes', ['all', ['>=', ['get', 'height'], minimum], ['in', ['get', 'status'], ['literal', statuses]]]);
        }
    }
    // MapLibre chooses pan or rotation on mousedown and already supports Ctrl + left drag.
    function commandDrag(event: MouseEvent) {
        if (event.button !== 0 || !event.metaKey || event.ctrlKey) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        map.getCanvas().dispatchEvent(
            new MouseEvent('mousedown', {
                bubbles: true,
                cancelable: true,
                view: window,
                button: 0,
                buttons: event.buttons,
                clientX: event.clientX,
                clientY: event.clientY,
                ctrlKey: true,
                shiftKey: event.shiftKey,
                altKey: event.altKey,
            }),
        );
    }

    onMount(() => {
        open = !matchMedia('(max-width: 720px), (max-height: 590px)').matches;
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
            for (const { properties } of data.features as { properties: Info }[]) {
                const key = properties.status;
                counts[key] = (counts[key] ?? 0) + 1;
            }
            region = city.region;
            date = data.date.slice(0, 10);
            const { center, zoom, pitch, bearing } = city;
            const camera = { center, zoom, pitch, bearing };
            gl.setWorkerUrl(new URL('./maplibre-gl-worker.mjs', location.href).href);
            map = new gl.Map({
                container,
                hash: true,
                transformRequest: tileRequest(city.aerial),
                style: city.style,
                ...camera,
                maxPitch: 89,
                maxBounds: city.bounds,
            });
            map.getCanvas().addEventListener('mousedown', commandDrag, true);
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
                const changeBase = basemaps(map, city.aerial);
                switchBase = (mode) => {
                    changeBase(mode);
                    updateVolumes();
                };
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
            map?.getCanvas().removeEventListener('mousedown', commandDrag, true);
            map?.remove();
        };
    });
</script>
<svelte:head>
    <title>{region} · SkyscraperMap</title>
    <meta name="theme-color" content="#192126" />
    <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 36 36'%3E%3Crect width='36' height='36' rx='7' fill='%23192126'/%3E%3Cpath fill='%23ff8a49' d='M5 30V15l6-3v18zm9 0V7l8-4v27zm11 0V13l6 3v14z'/%3E%3C/svg%3E" />
</svelte:head>
<div class="map" bind:this={container} role="region" aria-label={t.map}></div>
<main>
    <nav class="basemaps panel" aria-label={t.basemap}>
        {#each modes as key}
            {#if key !== 'aerial' || aerialYear}
                {@const name = key === 'aerial' ? `${t.aerial} · ${aerialYear}` : t[key]}
                <button disabled={!switchBase} aria-label={name} title={name} aria-pressed={background === key}
                    onclick={() => { background = key; switchBase?.(key); }}>
                    <svg class={key} viewBox="0 0 36 36" aria-hidden="true">
                        <rect width="36" height="36" fill="var(--land)" />
                        <path fill="var(--park)" d="M0 0h17l-6 13L0 17zm36 23v13H23l5-10z"/>
                        <path fill="none" stroke="var(--water)" stroke-width="7" d="M-5 30C10 32 10 12 19 11S29 15 40 2"/>
                        <path fill="none" stroke="var(--road)" stroke-width="1.6" d="M-3 8l41 19M4 39L22-3M-3 22l43-8M25 40L9-3"/>
                        <path fill="none" stroke="var(--road)" stroke-width="3" d="M-3 35L40 6"/>
                    </svg>
                    <span>{name}</span>
                </button>
            {/if}
        {/each}
    </nav>
    <header class="panel" class:open>
        <button class="brand" aria-expanded={open} aria-controls="filters" aria-label={`SkyscraperMap · ${region} · ${t.filters}`}
            onclick={()=>{open=!open; if(open) selected=undefined;}}>
            <svg width="37" height="42" viewBox="0 0 37 42" fill="currentColor" aria-hidden="true">
                <path d="M1 38V19l8-4v23zm12 0V8l10-5v35zm14 0V13l8 4v21z"/>
                <path d="M17 38V10m13 28V16M5 38V20" stroke="#192126" stroke-width="1.6"/>
            </svg>
            <span><strong>Skyscraper<em>Map</em></strong><small>{region}</small></span>
            <svg class="chevron" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="m3 6 5 5 5-5" stroke="currentColor" stroke-width="1.7" fill="none"/></svg>
        </button>
        <div id="filters" hidden={!open}>
            <div class="row"><h3>{t.title}</h3><button class="language" onclick={()=>{lang=lang==='en'?'fr':'en';document.documentElement.lang=lang+'-CA'}}>{t.language}</button></div>
            <nav class="stages" aria-label={t.title}>
                {#each stages as stage}
                    <button aria-pressed={stageChoice===stage} onclick={()=>preset(stage)}>{t[stage]}</button>
                {/each}
            </nav>
            <div class="filters">
                {#each keys as key}
                    <button aria-pressed={visible[key]} onclick={()=>{stageChoice=undefined;visible[key]=!visible[key];filter()}}>
                        <i style:--tone={colors[key]} class={key}></i>{t[key]}
                        <span title={t.features}>{counts[key] ?? ''}</span>
                        <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.65" fill="none" aria-hidden="true">
                            <path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/>
                            {#if !visible[key]}<path d="M3 3l18 18" stroke-width="2.6"/>{/if}
                        </svg>
                    </button>
                {/each}
            </div>
            <label>
                <span class="row">{t.minimum}<b>{minimum} m</b></span>
                <input type="range" min="0" max="150" step="5" value={minimum} oninput={(e)=>{minimum=Number(e.currentTarget.value);filter()}} />
            </label>
            <footer class="row">
                <time datetime={date}>OSM · {date}</time>
                <button onclick={()=>reset()}>
                    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M2 7a6 6 0 1 1 1 5M2 2v5h5"/></svg>
                    {t.reset}
                </button>
            </footer>
        </div>
    </header>
    {#if message}<output class="panel">{t[message]}</output>{/if}
    {#if selected}
        {@const tags=selected.tags}
        <aside class="panel">
            <div class="row">
                <h3><i style:--tone={colors[selected.status]}></i>{t[selected.status]}</h3>
                <button aria-label={t.close} onclick={()=>selected=undefined}>✕</button>
            </div>
            <h2>{tags.name || [tags['addr:housenumber'],tags['addr:street']].filter(Boolean).join(' ') || selected.osm || t.details}</h2>
            {#if selected.height}<p>{selected.height.toFixed(1)} m {selected.source==='height'?'':'· '+(selected.source==='fallback'?t.fallback:selected.source==='levels'?t.fromLevels:t.estimate)}</p>{/if}
            {#if tags['building:levels']}<p>{t.levels} · {tags['building:levels']}</p>{/if}
            {#if selected.osm}<a href={'https://www.openstreetmap.org/'+selected.osm} target="_blank" rel="noreferrer">{t.source} ↗</a>{/if}
            <details><summary>{selected.osm?t.tags:'OpenFreeMap'}</summary>{#each Object.entries(tags) as [k,v]}<div>{k} = {v}</div>{/each}</details>
        </aside>
    {/if}
</main>
<style>
    .map {position:fixed;inset:0}
    main {
        --ink:#192126; --paper:#faf3e6; --accent:#ff8949; --muted:#b4c0c4; --line:#3a454a; --gap:18px;
        font:14px/1.4 system-ui,sans-serif;color:var(--paper);
    }
    main * {box-sizing:border-box}
    .panel {position:fixed;background:var(--ink);border:1px solid #ffffff20;border-radius:13px;box-shadow:0 6px 25px #10202738,0 1px 4px #10202733}
    button {display:flex;align-items:center;gap:8px;cursor:pointer;color:inherit;background:none;border:0;padding:0;font:inherit}
    button:hover,a,button:focus-visible {color:var(--accent)}
    :focus-visible {outline:2px solid var(--accent);outline-offset:2px}
    .row {display:flex;align-items:center;justify-content:space-between}
    header {left:var(--gap);top:var(--gap);width:304px;max-height:calc(100dvh - 90px);overflow:auto;scrollbar-width:thin;color-scheme:dark}
    .brand {width:100%;padding:17px 18px;gap:12px;text-align:left;color:var(--accent)}
    strong {display:block;font:750 22px/1.1 system-ui;letter-spacing:-1px;color:var(--paper)}
    em {font:italic bold 24px/1 Georgia,serif;color:var(--accent);letter-spacing:-1.2px}
    small {display:block;font-size:12px;color:var(--muted);margin-top:4px;font-weight:500;letter-spacing:.15px}
    .chevron {margin-left:auto;color:var(--muted)}
    .open .chevron {transform:rotate(180deg)}
    .brand:hover .chevron {color:var(--accent)}
    #filters {padding:10px 18px 0;border-top:1px solid var(--line)}
    h3 {display:flex;align-items:center;gap:9px;font:600 11px/1.4 system-ui;letter-spacing:1.5px;text-transform:uppercase;margin:0;color:var(--muted)}
    .language {font-size:12px;padding:5px 0;text-decoration:underline;text-underline-offset:3px;text-decoration-color:#75848c}
    nav {display:flex;gap:3px}
    nav button {font-weight:600;font-size:12px;justify-content:center;border-radius:7px}
    .stages {padding:4px;margin:7px 0 14px;background:#0d1418;border-radius:10px}
    .stages button {flex:1;height:32px}
    .stages button[aria-pressed=true] {background:var(--accent);color:#24170e}
    .filters {border-bottom:1px solid var(--line);padding-bottom:11px;margin-bottom:14px}
    .filters button {height:37px;width:100%;gap:12px;text-align:left;font-weight:500;font-size:13px}
    i {display:block;width:12px;height:12px;border-radius:3px;background:var(--tone)}
    i.site {background:#c4973438;border:1px dashed #f3c765}
    i.crane {border-radius:50%;box-shadow:inset 0 0 0 2px #ffdf73}
    .filters span,time,b {font:12px ui-monospace,monospace;color:var(--muted)}
    .filters span {margin-left:auto;margin-right:5px}
    .filters svg {color:var(--muted)}
    .filters [aria-pressed=false] {color:#9ca6aa}
    .filters [aria-pressed=false] i {background:none;border:1px solid var(--tone);box-shadow:none}
    label {font-size:13px;font-weight:500}
    b {color:var(--accent);font-weight:bold}
    input {width:100%;accent-color:var(--accent);margin:10px 0 16px;cursor:pointer}
    footer {border-top:1px solid var(--line);height:48px;font-size:12px}
    time {font-size:11px}
    .basemaps {right:var(--gap);top:var(--gap);padding:5px}
    .basemaps button {padding:5px 10px 5px 5px;white-space:nowrap}
    .basemaps [aria-pressed=true] {background:var(--paper);color:var(--ink)}
    .basemaps svg {width:30px;height:30px;border-radius:5px}
    .light {--land:#d0d5d8;--park:#accba8;--water:#7caeba;--road:white}
    .dark {--land:#243342;--park:#254f43;--water:#091422;--road:#718194}
    .aerial {--land:#897760;--park:#435a34;--water:#1e3d50;--road:#d2bf9e}
    aside {bottom:76px;right:62px;padding:16px 20px;width:min(304px,calc(100vw - 76px));max-height:55dvh;overflow:auto;overflow-wrap:anywhere}
    aside button {width:28px;height:28px;justify-content:center}
    h2 {margin:8px 0;font-size:21px;letter-spacing:-.6px}
    p {margin:6px 0}
    details {margin-top:14px;font-size:12px;color:var(--muted)}
    summary {cursor:pointer}
    output {top:50%;left:50%;transform:translate(-50%,-50%);padding:12px}
    :global(.maplibregl-ctrl-group) {background:#192126;border-radius:10px;overflow:hidden}
    :global(.maplibregl-ctrl-group button span) {filter:invert(1)}
    :global(.maplibregl-ctrl-group button+button) {border-color:#3a454a}
    @media(max-width:720px),(max-height:590px){
        main {--gap:10px}
        .basemaps button {padding:5px}
        .basemaps span {display:none}
        header {width:min(304px,calc(100vw - 20px))}
        .brand {padding:10px 12px}
        header:not(.open) {width:auto}
        header:not(.open) .brand {gap:7px;padding:7px 9px}
        header:not(.open) .brand svg:first-child {width:23px;height:35px}
        header:not(.open) strong,header:not(.open) em {font-size:16px}
        header:not(.open) small {font-size:10px;margin-top:1px}
        header.open {top:70px;max-height:calc(100dvh - 150px)}
        header:has(~ aside) {display:none}
        .filters button {height:40px}
    }
    @media(max-width:365px){
        header:not(.open) .brand svg:first-child {display:none}
        .basemaps button {padding:4px}
        .basemaps svg {width:27px;height:31px}
    }
</style>
