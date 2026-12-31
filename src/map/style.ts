import type { Map as MapGL, StyleSpecification } from 'maplibre-gl'
import { assetUrl, embeddedJson } from '../data/embedded'
import { archiveUrl } from './archive'
import type { MapTheme } from '../time/clock'
const geo = (p: string) => embeddedJson(p) ?? new URL(assetUrl(p), location.href).href
const FONT = ['Overpass'], empty = { type: 'FeatureCollection' as const, features: [] }
const w = (...s: number[]) => ['interpolate', ['exponential', 1.6], ['zoom'], ...s]
const base = { source: 'vn' }
export function buildStyle(t: MapTheme): StyleSpecification {
  const layers = [
    { id: 'bg', type: 'background' },
    { id: 'earth', type: 'fill', ...base, 'source-layer': 'earth', filter: ['==', ['geometry-type'], 'Polygon'] },
    { id: 'green', type: 'fill', ...base, 'source-layer': 'landuse', filter: ['in', ['get', 'kind'], ['literal', ['park', 'forest', 'wood', 'nature_reserve', 'national_park', 'grass']]] },
    { id: 'water', type: 'fill', ...base, 'source-layer': 'water', filter: ['==', ['geometry-type'], 'Polygon'] },
    { id: 'stream', type: 'line', ...base, 'source-layer': 'water', filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-width': w(9, 0.6, 14, 1.6, 18, 7) } },
    { id: 'building', type: 'fill', ...base, 'source-layer': 'buildings', minzoom: 13 },
    { id: 'minor', type: 'line', ...base, 'source-layer': 'roads', minzoom: 11, filter: ['in', ['get', 'kind'], ['literal', ['minor_road', 'path', 'other']]], paint: { 'line-width': w(11, 0.4, 14, 1.2, 18, 9) } },
    { id: 'major', type: 'line', ...base, 'source-layer': 'roads', filter: ['in', ['get', 'kind'], ['literal', ['highway', 'major_road']]], paint: { 'line-width': w(6, 0.5, 11, 1.2, 14, 2.6, 18, 15) } },
    { id: 'place', type: 'symbol', ...base, 'source-layer': 'places', filter: ['all', ['==', ['geometry-type'], 'Point'], ['!', ['in', 'hu phố', ['coalesce', ['get', 'name'], '']]], ['!', ['in', 'dân phố', ['coalesce', ['get', 'name'], '']]]], layout: { 'text-field': ['coalesce', ['get', 'name:vi'], ['get', 'name']], 'text-font': FONT, 'text-size': ['interpolate', ['linear'], ['zoom'], 5, 11, 12, 14], 'text-max-width': 8, 'symbol-sort-key': ['coalesce', ['get', 'sort_key'], ['get', 'min_zoom'], 0] } },
    { id: 'road-name', type: 'symbol', ...base, 'source-layer': 'roads', minzoom: 14, layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': FONT, 'text-size': 11 } },
    { id: 'outside', type: 'fill', source: 'outside', paint: { 'fill-antialias': false } },
    { id: 'outside-land', type: 'fill', source: 'outside-land' },
    { id: 'border', type: 'line', source: 'vietnam', paint: { 'line-width': 1, 'line-dasharray': [4, 2, 1, 2] } },
    { id: 'hl', type: 'line', source: 'net', filter: ['==', ['get', 'hl'], true], layout: { 'line-cap': 'round' }, paint: { 'line-color': '#F2C230', 'line-width': 15, 'line-offset': ['get', 'offset'] } },
    { id: 'rail-case', type: 'line', source: 'net', filter: ['==', ['get', 'type'], 'rail'], layout: { 'line-cap': 'round' }, paint: { 'line-color': '#FFFFFF', 'line-width': 6.6, 'line-offset': ['get', 'offset'] } },
    { id: 'rail', type: 'line', source: 'net', filter: ['==', ['get', 'type'], 'rail'], layout: { 'line-cap': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': 4.6, 'line-offset': ['get', 'offset'] } },
    { id: 'walk-case', type: 'line', source: 'net', filter: ['==', ['get', 'type'], 'walk'], paint: { 'line-color': '#FFFFFF', 'line-width': 5, 'line-opacity': 0.92, 'line-offset': ['get', 'offset'] } },
    { id: 'walk', type: 'line', source: 'net', filter: ['==', ['get', 'type'], 'walk'], paint: { 'line-color': '#000000', 'line-width': 2.4, 'line-dasharray': [2, 1.6], 'line-offset': ['get', 'offset'] } },
    { id: 'aux-case', type: 'line', source: 'aux', filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-color': '#FFFFFF', 'line-width': 5 } },
    { id: 'aux', type: 'line', source: 'aux', filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-color': ['get', 'color'], 'line-width': 2.6, 'line-dasharray': [1, 1.4] } },
    { id: 'badge', type: 'symbol', source: 'net', filter: ['==', ['get', 'type'], 'badge'], layout: { 'text-field': ['get', 'text'], 'text-font': ['Overpass Bold', 'Overpass'], 'text-size': 13, 'text-offset': ['get', 'shift'], 'text-allow-overlap': true }, paint: { 'text-color': ['get', 'ink'], 'text-halo-color': ['get', 'color'], 'text-halo-width': 3 } },
    { id: 'station', type: 'circle', source: 'stations', paint: { 'circle-radius': ['case', ['get', 'hub'], 8, 5.5], 'circle-color': ['case', ['get', 'on'], '#F2C230', '#FFFFFF'], 'circle-stroke-color': '#14171A', 'circle-stroke-width': 2.6 } },
    { id: 'station-name', type: 'symbol', source: 'stations', layout: { 'text-field': ['get', 'name'], 'text-font': ['Overpass Bold', 'Overpass'], 'text-size': 14, 'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': 0.95, 'text-justify': 'auto', 'text-max-width': 12, 'symbol-sort-key': ['case', ['get', 'on'], 0, ['get', 'hub'], 1, 2] } },
    { id: 'pin', type: 'circle', source: 'aux', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': 8, 'circle-color': ['get', 'color'], 'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': 3 } },
    { id: 'pin-text', type: 'symbol', source: 'aux', filter: ['==', ['geometry-type'], 'Point'], layout: { 'text-field': ['get', 'text'], 'text-font': ['Overpass Bold', 'Overpass'], 'text-size': 13, 'text-offset': [0, -1.7], 'text-allow-overlap': true } },
  ]
  const p = paints(t)
  return { version: 8, sources: {
    vn: { type: 'vector', url: archiveUrl() },
    vietnam: { type: 'geojson', data: geo('/geo/vietnam.json') }, outside: { type: 'geojson', data: geo('/geo/outside.json') }, 'outside-land': { type: 'geojson', data: geo('/geo/outside-land.json') },
    net: { type: 'geojson', data: empty }, stations: { type: 'geojson', data: empty }, aux: { type: 'geojson', data: empty },
  }, layers: layers.map(l => ({ ...l, paint: { ...(l as { paint?: object }).paint, ...p[l.id] } })) } as unknown as StyleSpecification
}
/** Only colours that follow the day. Route colours, walking dashes and markers are never tinted. */
const paints = (t: MapTheme): Record<string, Record<string, string | number>> => ({
  bg: { 'background-color': t.water }, earth: { 'fill-color': t.land }, green: { 'fill-color': t.green }, water: { 'fill-color': t.water }, stream: { 'line-color': t.water },
  building: { 'fill-color': t.building }, minor: { 'line-color': t.minor }, major: { 'line-color': t.major }, border: { 'line-color': t.border },
  outside: { 'fill-color': t.seaOut }, 'outside-land': { 'fill-color': t.landOut },
  place: { 'text-color': t.label, 'text-opacity': 0.72, 'text-halo-color': t.halo, 'text-halo-width': 1.4 }, 'road-name': { 'text-color': t.label, 'text-opacity': 0.6, 'text-halo-color': t.halo, 'text-halo-width': 1.2 },
  'station-name': { 'text-color': t.label, 'text-halo-color': t.halo, 'text-halo-width': 2 }, 'pin-text': { 'text-color': t.label, 'text-halo-color': t.halo, 'text-halo-width': 2 },
})
export const applyTheme = (m: MapGL, t: MapTheme) => { for (const [id, ps] of Object.entries(paints(t))) for (const [k, v] of Object.entries(ps)) if (typeof v === 'string' && m.getLayer(id)) m.setPaintProperty(id, k as never, v as never) }
