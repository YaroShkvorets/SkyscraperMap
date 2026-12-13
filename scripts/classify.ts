type Tags = Record<string, string>;
function metres(value: string) {
    const match = /^([\d.]+)\s*(m|ft|')?$/.exec(value?.trim());
    return match ? Number(match[1]) * (match[2] && match[2] !== 'm' ? 0.3048 : 1) : 0;
}
export function classify(t: Tags) {
    const part = t['building:part'];
    if (t.man_made === 'crane') return { kind: 'crane', status: 'crane' };
    if (
        t.highway ||
        t.railway ||
        ['road', 'motorway', 'rail', 'highway', 'railway', 'trunk', 'primary', 'secondary', 'tertiary', 'residential_road', 'cycleway', 'footway'].includes(
            t.construction,
        )
    )
        return;
    const active = (k: string) => !!t[k] && t[k] !== 'no';
    const renovation =
        (active('building') || active('building:part')) && (t.renovation === 'yes' || t.construction === 'renovation' || t.construction === 'reconstruction');
    const construction =
        [part, t.building].includes('construction') ||
        active('construction:building') ||
        active('construction:building:part') ||
        (active('building') && active('construction'));
    const proposed =
        [part, t.building].includes('proposed') ||
        active('proposed:building') ||
        active('proposed:building:part') ||
        (active('building') && active('proposed'));
    if (!renovation && !construction && !proposed) return t.landuse === 'construction' ? { kind: 'site', status: 'site' } : undefined;
    const height = metres(t.height),
        levels = Number(t['building:levels']);
    const top = height || (levels > 0 ? levels * 3.1 + metres(t['roof:height']) : 9);
    const base = metres(t.min_height) || Number(t['building:min_level']) * 3.1 || 0;
    return {
        kind: part || active('construction:building:part') || active('proposed:building:part') ? 'part' : 'building',
        status: renovation ? 'renovation' : construction ? 'construction' : 'proposed',
        height: top,
        base: base >= 0 && base < top ? base : 0,
        source: height ? 'height' : levels > 0 ? 'levels' : 'fallback',
    };
}
