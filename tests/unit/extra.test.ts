import { describe, expect, it } from 'vitest'
import { loadProject, projectKey, readRoot, removeProject, ROOT, saveProject } from '../../src/data/storage'
import * as D from '../../src/domain/project'
import { segDist } from '../../src/domain/geo'
import { layout } from '../../src/schematic/layout'
import { planRoutes } from '../../src/trip/route'
import type { Project } from '../../src/domain/types'
class Mem { m = new Map<string, string>(); limit = Infinity; get length() { return this.m.size } key(i: number) { return [...this.m.keys()][i] ?? null } getItem(k: string) { return this.m.get(k) ?? null } removeItem(k: string) { this.m.delete(k) } clear() { this.m.clear() }
  setItem(k: string, v: string) { if (v.length > this.limit) throw new DOMException('full', 'QuotaExceededError'); this.m.set(k, v) } }
const mem = () => new Mem() as unknown as Storage & Mem
const grid = (n: number, w: number) => {
  let p: Project = D.createProject('Lưới'); const ids: string[] = []
  for (let i = 0; i < n; i++) { const r = D.addStation(p, i ? `Ga ${i}` : 'Central', 106 + (i % w) * 0.01, 10 + Math.floor(i / w) * 0.01); p = r.project; ids.push(r.id) }
  for (let i = 0; i < n; i++) { if ((i + 1) % w && i + 1 < n) p = D.addRail(p, 'number', String(1 + Math.floor(i / w)), ids[i], ids[i + 1]).project; if (i + w < n) p = D.addRail(p, 'number', String(100 + i % w), ids[i], ids[i + w]).project }
  return p
}
describe('storage', () => {
  it('P01 keeps maps apart and deletes only one', () => { const s = mem(), a = D.createProject('A'), b = D.createProject('B'); saveProject(a, s); saveProject(b, s); const a2 = D.addStation(a, 'X', 106, 10).project; saveProject(a2, s); expect(loadProject(a.id, s).stations).toHaveLength(1); expect(loadProject(b.id, s)).toEqual(b); removeProject(a.id, s); expect(readRoot(s).projects.map(p => p.id)).toEqual([b.id]); expect(s.getItem(projectKey(a.id))).toBeNull() })
  it('P02 a full store throws and keeps the previous save', () => { const s = mem(), a = D.createProject('A'); saveProject(a, s); s.limit = 10; expect(() => saveProject(D.addStation(a, 'X', 106, 10).project, s)).toThrow(); s.limit = Infinity; expect(loadProject(a.id, s)).toEqual(a) })
  it('a broken index is kept aside and rebuilt from the maps', () => { const s = mem(), a = D.createProject('A'); saveProject(a, s); s.setItem(ROOT, '{oops'); expect(readRoot(s).projects[0].id).toBe(a.id); expect([...s.m.keys()].some(k => k.includes(':broken:'))).toBe(true) })
  it('rejects unknown versions and dangling edges', () => { const a = D.createProject('A'); expect(() => D.parseProject({ ...a, schemaVersion: 9 })).toThrow(); expect(() => D.parseProject({ ...a, walkEdges: [{ id: 'w', a: 'x', b: 'y' }] })).toThrow() })
})
describe('schematic', () => {
  it('is stable on rename and never hides an edge under another pair', () => {
    let p = D.createProject('S'); const id: string[] = []; for (const [n, x, y] of [['Central', 106.6985, 10.7713], ['Ba Son', 106.7065, 10.7835], ['Tân Định', 106.69, 10.789]] as const) { const r = D.addStation(p, n, x, y); p = r.project; id.push(r.id) }
    p = D.addRail(p, 'number', '1', id[1], id[2]).project; p = D.addWalk(p, id[0], id[2]).project; p = D.addRail(p, 'number', '2', id[0], id[1]).project
    const g = layout(p); expect(layout(D.renameStation(p, id[0], 'Khác'))).toEqual(g)
    for (const e of g.edges) for (const f of g.edges) if (e.id < f.id) { const a = e.pts, k = a.length >> 1, m = [(a[k - 1][0] + a[k][0]) / 2, (a[k - 1][1] + a[k][1]) / 2]; expect(Math.min(...f.pts.slice(1).map((q, i) => segDist(m[0], m[1], f.pts[i][0], f.pts[i][1], q[0], q[1])))).toBeGreaterThan(5) }
  })
  it('handles 300 stations and about 570 edges', () => {
    const p = grid(300, 20); expect(p.railEdges.length).toBeGreaterThan(550); let t = performance.now(); layout(p); const a = performance.now() - t; t = performance.now(); const r = planRoutes(p, p.stations[0], p.stations[299]); const b = performance.now() - t
    console.log(`layout ${a.toFixed(0)} ms, ${r.length} plans ${b.toFixed(0)} ms, edges ${p.railEdges.length}`); expect(r[0].hops).toBeGreaterThan(20); expect(a).toBeLessThan(3000)
  })
})
