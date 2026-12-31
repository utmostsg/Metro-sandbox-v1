import { segDist } from '../domain/geo'
import type { Project } from '../domain/types'
export interface Lane { id: string; type: 'rail' | 'walk'; lineId: string | null; a: string; b: string; offset: number }
export const LANE_PX = 7
/** Parallel edges get fixed side-by-side lanes, ordered by line ID within a sorted station pair. */
export function lanes(p: Project): Lane[] {
  const groups = new Map<string, Lane[]>()
  for (const e of [...p.railEdges.map(e => ({ ...e, type: 'rail' as const })), ...p.walkEdges.map(e => ({ ...e, type: 'walk' as const, lineId: null }))]) {
    const [a, b] = e.a < e.b ? [e.a, e.b] : [e.b, e.a], k = a + b
    groups.set(k, [...(groups.get(k) ?? []), { id: e.id, type: e.type, lineId: e.lineId, a, b, offset: 0 }])
  }
  return [...groups.values()].flatMap(g => g.sort((x, y) => (x.lineId ?? '~') < (y.lineId ?? '~') ? -1 : 1).map((l, i) => ({ ...l, offset: (i - (g.length - 1) / 2) * LANE_PX })))
}
export type Pt = [number, number]
/** Offsets to the right of travel with y down, matching MapLibre line-offset. */
export function offsetPath(pts: Pt[], d: number): Pt[] {
  if (!d) return pts
  const n = pts.slice(1).map((q, i) => { const dx = q[0] - pts[i][0], dy = q[1] - pts[i][1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l] as Pt })
  return pts.map((p, i) => {
    const u = n[Math.max(0, i - 1)], v = n[Math.min(n.length - 1, i)], mx = u[0] + v[0], my = u[1] + v[1], m = (mx * mx + my * my) / 2 || 1
    return [p[0] + mx / m * d, p[1] + my / m * d]
  })
}
/** Nearest edge, or every edge that is too close to call. */
export function pickEdges(x: number, y: number, list: { id: string; pts: Pt[] }[], radius = 13): string[] {
  const hits = list.map(l => ({ id: l.id, d: Math.min(...l.pts.slice(1).map((q, i) => segDist(x, y, l.pts[i][0], l.pts[i][1], q[0], q[1]))) })).filter(h => h.d <= radius).sort((a, b) => a.d - b.d)
  return hits.filter(h => h.d - hits[0].d < 3).map(h => h.id)
}
