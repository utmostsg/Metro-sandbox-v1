export interface LngLat { lng: number; lat: number }
export type Ring = number[][]
export type MultiPolygon = Ring[][]
const rad = Math.PI / 180, R = 6371.0088
export function haversineKm(a: LngLat, b: LngLat) {
  const h = Math.sin((b.lat - a.lat) * rad / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lng - a.lng) * rad / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)))
}
export function inRing(x: number, y: number, r: Ring) {
  let c = false
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c
  return c
}
/** Even-odd over every ring, so holes and multi-part tile polygons are both handled. */
export const inRings = (x: number, y: number, rings: Ring[]) => rings.reduce((c, r) => inRing(x, y, r) !== c, false)
export const inMultiPolygon = (p: LngLat, mp: MultiPolygon) => mp.some(poly => inRings(p.lng, p.lat, poly))
export function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy
  const t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0
  return Math.hypot(px - ax - t * dx, py - ay - t * dy)
}
