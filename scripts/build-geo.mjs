// Builds public/geo/*.json from data-source/. Vietnam boundary: OSM relation 49915, unmodified coverage.
import fs from 'node:fs'
import pc from 'polygon-clipping'
import simplify from 'simplify-js'
const read = f => JSON.parse(fs.readFileSync(new URL('../data-source/' + f, import.meta.url)))
const polys = g => g.type === 'GeometryCollection' ? g.geometries.flatMap(polys) : g.type === 'Polygon' ? [g.coordinates] : g.coordinates
const r = (n, d) => Math.round(n * 10 ** d) / 10 ** d
const simp = (ps, tol, d) => ps.map(p => p.map(ring => {
  const s = simplify(ring.map(([x, y]) => ({ x, y })), tol, true).map(q => [r(q.x, d), r(q.y, d)])
  return s.length >= 4 ? s : null
}).filter(Boolean)).filter(p => p.length)
const vnRaw = polys(read('vn_osm.geojson'))
const vn = simp(vnRaw, 0.00005, 5)        // about 5 m, used for placement checks
const vnMask = simp(vnRaw, 0.0005, 5)     // about 50 m, used for drawing only
const world = [[[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]]]
const land = simp(read('ne_50m_land.geojson').features.flatMap(f => polys(f.geometry)), 0.01, 3)
const outside = pc.difference([world], vnMask)
const outsideLand = pc.difference(land, vnMask)
const write = (n, coordinates) => {
  const s = JSON.stringify({ type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates } })
  fs.writeFileSync(new URL('../public/geo/' + n, import.meta.url), s); console.log(n, (s.length / 1024 | 0) + ' KB')
}
write('vietnam.json', vn); write('outside.json', outside); write('outside-land.json', outsideLand)
