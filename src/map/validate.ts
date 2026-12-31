import { VectorTile } from '@mapbox/vector-tile'
import { PbfReader } from 'pbf'
import { CONFIG } from '../data/config'
import { assetBytes } from '../data/embedded'
import { archive } from './archive'
import { inMultiPolygon, inRings, segDist, type LngLat, type MultiPolygon } from '../domain/geo'

export type Verdict = { ok: true } | { ok: false; reason: 'outside' | 'water' | 'unavailable'; message: string }
const no = (reason: 'outside' | 'water' | 'unavailable', message: string): Verdict => ({ ok: false, reason, message })

let boundary: Promise<MultiPolygon> | null = null
const vietnam = () => boundary ??= assetBytes('/geo/vietnam.json').then(b => JSON.parse(new TextDecoder().decode(b))).then(f => f.geometry.coordinates as MultiPolygon).catch(e => { boundary = null; throw e })

/** Checks source geometry at a fixed zoom, never screen pixels, so the camera cannot change the answer. */
export function checkTile(data: ArrayBuffer, u: number, v: number, lat: number, zoom: number = CONFIG.TILE_ZOOM): Verdict {
  const t = new VectorTile(new PbfReader(new Uint8Array(data))), earth = t.layers.earth, water = t.layers.water
  const rings = (f: { loadGeometry(): { x: number; y: number }[][] }) => f.loadGeometry().map(r => r.map(q => [q.x, q.y]))
  let land = false
  if (earth) for (let i = 0; i < earth.length && !land; i++) { const f = earth.feature(i); if (f.type === 3) land = inRings(u * earth.extent, v * earth.extent, rings(f)) }
  if (!land) return no('water', 'Điểm này nằm trên mặt nước. Ga chỉ đặt được trên đất liền hoặc đảo.')
  if (water) {
    const x = u * water.extent, y = v * water.extent, metre = water.extent * 2 ** zoom / (40075016.7 * Math.cos(lat * Math.PI / 180))
    for (let i = 0; i < water.length; i++) {
      const f = water.feature(i), kind = String(f.properties.kind ?? ''); if (kind === 'reef') continue
      if (f.type === 3 && inRings(x, y, rings(f))) return no('water', 'Điểm này nằm trên sông, hồ hoặc mặt nước.')
      if (f.type === 2) { const buf = (CONFIG.WATER_BUFFER_M[kind] ?? CONFIG.WATER_BUFFER_M.other) * metre
        for (const r of rings(f)) for (let j = 1; j < r.length; j++) if (segDist(x, y, r[j - 1][0], r[j - 1][1], r[j][0], r[j][1]) <= buf) return no('water', 'Điểm này nằm trên dòng sông hoặc suối.') }
    }
  }
  return { ok: true }
}
export async function inVietnam(p: LngLat) { return inMultiPolygon(p, await vietnam()) }
export async function validateStation(p: LngLat): Promise<Verdict> {
  try {
    if (!await inVietnam(p)) return no('outside', 'Ngoài lãnh thổ Việt Nam. Chỉ xây được trong nước.')
    const tiles = archive(), z = Math.min(CONFIG.TILE_ZOOM, (await tiles.getHeader()).maxZoom), n = 2 ** z, s = Math.sin(p.lat * Math.PI / 180), fx = (p.lng + 180) / 360 * n, fy = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n
    const t = await tiles.getZxy(z, Math.floor(fx), Math.floor(fy))
    if (!t) return no('unavailable', 'Khu vực này chưa có dữ liệu mặt nước nên chưa thể đặt ga.')
    return checkTile(t.data, fx % 1, fy % 1, p.lat, z)
  } catch { return no('unavailable', 'Chưa tải được dữ liệu bản đồ để kiểm tra. Hãy thử lại.') }
}
