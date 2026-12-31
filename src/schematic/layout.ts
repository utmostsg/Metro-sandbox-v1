import { lanes, offsetPath, type Lane, type Pt } from '../map/lanes'
import { segDist } from '../domain/geo'
import type { Project } from '../domain/types'
export const CELL = 96
export interface SchematicEdge extends Lane { pts: Pt[] }
export interface Schematic { nodes: Map<string, { x: number; y: number; label: { x: number; y: number; anchor: 'start' | 'middle' | 'end' } }>; edges: SchematicEdge[]; box: [number, number, number, number] }
/** Deterministic: depends on positions, IDs and topology only, so renaming or recolouring never moves anything. */
export function layout(p: Project): Schematic {
  const n = p.stations.length, side = Math.max(2, Math.ceil(Math.sqrt(n) * 1.9))
  const axis = (v: (s: Project['stations'][0]) => number) => {
    const sorted = [...p.stations].sort((a, b) => v(a) - v(b) || (a.id < b.id ? -1 : 1)), lo = v(sorted[0] ?? { lng: 0, lat: 0 } as never), hi = v(sorted[n - 1] ?? { lng: 0, lat: 0 } as never)
    return new Map(sorted.map((s, i) => [s.id, 0.45 * (hi > lo ? (v(s) - lo) / (hi - lo) : 0.5) + 0.55 * (n > 1 ? i / (n - 1) : 0.5)]))
  }
  const X = axis(s => s.lng), Y = axis(s => -s.lat), taken = new Set<string>(), at = new Map<string, Pt>()
  for (const s of [...p.stations].sort((a, b) => a.id < b.id ? -1 : 1)) {
    const gx = X.get(s.id)! * side * 1.35, gy = Y.get(s.id)! * side; let best: Pt = [0, 0], d = Infinity
    for (let r = 0; r < side + 3 && d === Infinity; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
      const q: Pt = [Math.round(gx) + i, Math.round(gy) + j], e = (q[0] - gx) ** 2 + (q[1] - gy) ** 2; if (!taken.has(q.join()) && e < d) { d = e; best = q }
    }
    taken.add(best.join()); at.set(s.id, [best[0] * CELL, best[1] * CELL])
  }
  const clash = (pts: Pt[], a: string, b: string) => { let c = 0; for (const [id, q] of at) if (id !== a && id !== b && pts.slice(1).some((v, i) => segDist(q[0], q[1], pts[i][0], pts[i][1], v[0], v[1]) < 18)) c++; return c }
  // Two different station pairs must not share a stretch of track, or one edge would hide the other.
  const paths = new Map<string, Pt[]>(), placed: [Pt, Pt][] = []
  const overlap = (pts: Pt[]) => { let c = 0; for (let i = 1; i < pts.length; i++) { const [u, v] = [pts[i - 1], pts[i]], L = Math.hypot(v[0] - u[0], v[1] - u[1]), n = Math.floor(L / 12); if (!L) continue
    for (let k = 1; k < n; k++) { const x = u[0] + (v[0] - u[0]) * k / n, y = u[1] + (v[1] - u[1]) * k / n
      if (placed.some(([a, b]) => Math.min(a[0], b[0]) - 9 < x && x < Math.max(a[0], b[0]) + 9 && Math.min(a[1], b[1]) - 9 < y && y < Math.max(a[1], b[1]) + 9 && segDist(x, y, a[0], a[1], b[0], b[1]) < 9 && Math.abs((v[0] - u[0]) * (b[1] - a[1]) - (v[1] - u[1]) * (b[0] - a[0])) < 0.35 * L * Math.hypot(b[0] - a[0], b[1] - a[1]))) c++ } } return c }
  const cost = (pts: Pt[], a: string, b: string) => clash(pts, a, b) * 40 + overlap(pts)
  const path = (a: string, b: string) => {
    const k = a + b; if (paths.has(k)) return paths.get(k)!
    const [x0, y0] = at.get(a)!, [x1, y1] = at.get(b)!, dx = x1 - x0, dy = y1 - y0, m = Math.min(Math.abs(dx), Math.abs(dy)), sx = Math.sign(dx), sy = Math.sign(dy)
    const wide = Math.abs(dx) > Math.abs(dy), rest = Math.abs(Math.abs(dx) - Math.abs(dy)), h = rest / 2, ux = wide ? sx : 0, uy = wide ? 0 : sy
    const options: Pt[][] = !m || !rest ? [[[x0, y0], [x1, y1]]] : [
      [[x0, y0], [x0 + sx * m, y0 + sy * m], [x1, y1]], [[x0, y0], [x1 - sx * m, y1 - sy * m], [x1, y1]],
      [[x0, y0], [x0 + ux * h, y0 + uy * h], [x0 + ux * h + sx * m, y0 + uy * h + sy * m], [x1, y1]]]
    const best = options.map(o => [cost(o, a, b), o] as const).reduce((u, v) => v[0] < u[0] ? v : u)
    let pts = best[1]
    if (best[0] > 2) { const L = Math.hypot(dx, dy) || 1, off = CELL * 0.42, nx = -dy / L * off, ny = dx / L * off; let low = best[0]; const bow = (k: number): Pt[] => k ? [[x0, y0], [x0 + dx * 0.25 + nx * k, y0 + dy * 0.25 + ny * k], [x0 + dx * 0.75 + nx * k, y0 + dy * 0.75 + ny * k], [x1, y1]] : [[x0, y0], [x1, y1]]
      for (const k of [0, 1, -1]) { const o = bow(k), c = cost(o, a, b); if (c < low) { low = c; pts = o } } }
    for (let i = 1; i < pts.length; i++) placed.push([pts[i - 1], pts[i]])
    paths.set(k, pts); return pts
  }
  const edges = lanes(p).sort((u, v) => u.a + u.b + u.id < v.a + v.b + v.id ? -1 : 1).map(l => ({ ...l, pts: offsetPath(path(l.a, l.b), l.offset) }))
  const nodes: Schematic['nodes'] = new Map()
  for (const [id, [x, y]] of at) {
    const dirs = edges.filter(e => e.a === id || e.b === id).map(e => { const q = e.a === id ? e.pts : [...e.pts].reverse(); return Math.atan2(q[1][1] - q[0][1], q[1][0] - q[0][0]) })
    const free = (t: number) => Math.min(Math.PI, ...dirs.map(d => Math.abs(Math.atan2(Math.sin(d - t), Math.cos(d - t)))))
    const [t] = [0, -Math.PI / 4, Math.PI / 4, Math.PI, -Math.PI / 2, Math.PI / 2, -3 * Math.PI / 4, 3 * Math.PI / 4].map((a, i) => [a, free(a) - i * 0.03]).reduce((u, v) => v[1] > u[1] ? v : u)
    const c = Math.cos(t), s = Math.sin(t)
    nodes.set(id, { x, y, label: { x: x + c * 17, y: y + s * 20 + 5, anchor: Math.abs(c) < 0.1 ? 'middle' : c > 0 ? 'start' : 'end' } })
  }
  const xs = [...at.values()].map(q => q[0]), ys = [...at.values()].map(q => q[1])
  return { nodes, edges, box: n ? [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] : [0, 0, 1, 1] }
}
