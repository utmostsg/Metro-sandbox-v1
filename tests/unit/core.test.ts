import { describe, expect, it } from 'vitest'
import { CONFIG } from '../../src/data/config'
import { allocateColor } from '../../src/domain/colors'
import { haversineKm } from '../../src/domain/geo'
import * as D from '../../src/domain/project'
import type { Project } from '../../src/domain/types'
import { CYCLE, trainAt } from '../../src/station3d/fsm'
import { mapTheme, tintAt, visualPhase } from '../../src/time/clock'
import { checkOrigin, issueTicket, planRoutes, planTimes } from '../../src/trip/route'

const KM = 1 / (6371.0088 * Math.PI / 180) // degrees latitude per km
const at = (km: number) => ({ lng: 106, lat: 10 + km * KM })
function net(names: [string, number][]) {
  let p = D.createProject('T'); const id: Record<string, string> = {}
  for (const [n, km] of names) { const r = D.addStation(p, n, at(km).lng, at(km).lat); p = r.project; id[n] = r.id }
  return { p, id }
}
const rail = (p: Project, l: string, a: string, b: string) => D.addRail(p, l.startsWith('#') ? 'color' : 'number', l, a, b)

describe('network', () => {
  it('G01/G02 keeps parallel edges, stable colours and canonical numbers', () => {
    let { p, id } = net([['Central', 0], ['B', 2], ['C', 4]])
    expect(p.stations[0]).toMatchObject({ status: null, defaultFloor: null })
    p = rail(p, '1', id.Central, id.B).project; const c1 = p.lines[0].displayColor
    p = rail(p, '2', id.B, id.Central).project; p = rail(p, '01', id.B, id.C).project
    expect(p.lines).toHaveLength(2); expect(p.railEdges).toHaveLength(3)
    expect(p.lines[1].displayColor).not.toBe(c1); expect(D.parseProject(JSON.parse(JSON.stringify(p))).lines[0].displayColor).toBe(c1)
    expect(() => rail(p, '1', id.B, id.Central)).toThrow(); expect(() => rail(p, '1', id.B, id.B)).toThrow()
    expect(() => rail(p, '#FF0000', id.B, id.C)).toThrow(); expect(() => rail(p, '0', id.B, id.C)).toThrow()
  })
  it('G03 reuses a colour line', () => {
    let { p, id } = net([['A', 0], ['B', 2], ['C', 4]])
    p = rail(p, '#d7263d', id.A, id.B).project; p = rail(p, '#D7263D', id.B, id.C).project
    expect(p.lines).toHaveLength(1); expect(p.lines[0].identifierType).toBe('color')
  })
  it('allocates distinct colours beyond the palette', () => { const u: string[] = []; for (let i = 0; i < 80; i++) u.push(allocateColor(u)); expect(new Set(u).size).toBe(80) })
  it('G05 deletes the exact edge and reports a real split only', () => {
    let { p, id } = net([['A', 0], ['B', 2], ['C', 4]])
    const r = rail(p, '1', id.A, id.B); p = rail(r.project, '2', id.A, id.B).project; p = rail(p, '1', id.B, id.C).project; p = D.addWalk(p, id.A, id.C).project
    const d = D.deleteRail(p, r.id)
    expect(d.breaks).toHaveLength(1); expect(d.breaks[0].components).toHaveLength(2)
    expect(d.project.railEdges).toHaveLength(2); expect(d.project.walkEdges).toHaveLength(1)
    const cyc = rail(p, '1', id.A, id.C).project; expect(D.deleteRail(cyc, r.id).breaks).toHaveLength(0)
    const fixed = rail(d.project, '1', id.A, id.B).project; expect(D.splitLines(fixed)).toHaveLength(0)
  })
  it('G06 deleting a hub removes every reference', () => {
    let { p, id } = net([['A', 0], ['B', 2], ['C', 4]])
    p = rail(p, '1', id.A, id.B).project; p = rail(p, '1', id.B, id.C).project; p = D.addWalk(p, id.A, id.C).project; p = D.addWalk(p, id.A, id.B).project
    const d = D.deleteStation(p, id.B)
    expect(d.project).toMatchObject({ railEdges: [], floors: [] }); expect(d.project.walkEdges).toHaveLength(1); expect(d.orphans).toHaveLength(2)
    D.parseProject(d.project)
  })
  it('deleting the only edge empties a line and keeps its colour', () => {
    const { p, id } = net([['A', 0], ['B', 2]]); const r = rail(p, '7', id.A, id.B), d = D.deleteRail(r.project, r.id)
    expect(d.breaks).toHaveLength(0); expect(d.emptied).toHaveLength(1); expect(d.project.colorLedger['7']).toBe(r.project.lines[0].displayColor)
  })
})
describe('gates', () => {
  it('U01/U02 unlocks in order and relocks on change', () => {
    expect(D.gates(D.createProject('x'))).toMatchObject({ g1: false, g2: false })
    let { p, id } = net([['A', 0], ['B', 2], ['C', 4]]); const l = rail(p, '1', id.A, id.B); p = l.project
    p = D.setStatus(p, id.A, 'underground'); expect(() => D.setFloor(p, id.A, l.lineId, -1)).toThrow()
    p = D.setStatus(p, id.B, 'sky'); p = D.setStatus(p, id.C, 'ground'); expect(D.gates(p)).toMatchObject({ g1: true, g2: false })
    expect(() => D.setFloor(p, id.A, l.lineId, 1)).toThrow(); expect(() => D.setFloor(p, id.C, null, 1)).toThrow()
    p = D.setFloor(p, id.A, l.lineId, -2); p = D.setFloor(p, id.B, l.lineId, 1); expect(D.gates(p).g2).toBe(false)
    p = D.setFloor(p, id.C, null, 0); expect(D.gates(p).g2).toBe(true)
    const s = D.setStatus(p, id.A, 'sky'); expect(D.gates(s)).toMatchObject({ g1: true, g2: false, noFloor: [id.A] }); expect(D.floorOf(s, id.B, l.lineId)).toBe(1)
    expect(D.gates(D.addStation(p, 'New', 106, 11).project)).toMatchObject({ g1: false, g2: false })
    expect(D.gates(rail(p, '2', id.B, id.C).project).noFloor).toEqual([id.B, id.C])
  })
})
describe('trips', () => {
  const fixture = () => {
    let { p, id } = net([['Sài Gòn CENTRAL', 0], ['B', 2], ['C', 3], ['D', 5]])
    p = rail(p, '#D7263D', id['Sài Gòn CENTRAL'], id.B).project; p = rail(p, '#D7263D', id.B, id.C).project; p = rail(p, '#1B6FD1', id.C, id.D).project
    return { p, id }
  }
  it('T02 matches the brief fixture', () => {
    const { p } = fixture(), [r, ...rest] = planRoutes(p, at(-0.5), at(5.2))
    expect(rest).toHaveLength(0); expect(r.costVnd).toBe(24000); expect(r.km).toBeCloseTo(5.7, 6); expect(r.seconds).toBeCloseTo(560 + 5 / 35 * 3600 + 210, 3)
    expect(r.legs.filter(l => l.kind === 'ride').map(l => l.costVnd)).toEqual([16000, 8000]); expect(r.legs.map(l => l.kind)).toEqual(['access', 'ride', 'transfer', 'ride', 'egress'])
  })
  it('T01 Central rules', () => {
    const { p } = net([['Bến Thành', 0]]); expect(() => checkOrigin(p, at(0))).toThrow(/Central/)
    const c = fixture().p; expect(() => checkOrigin(c, at(-100.01))).toThrow(/100 km/); expect(checkOrigin(c, at(-99.999))!.km).toBeLessThan(100)
  })
  it('T03 disconnected, same station and distinct alternatives', () => {
    const { p } = fixture(), far = D.addStation(p, 'Far', at(50).lng, at(50).lat).project
    expect(() => planRoutes(far, at(0), at(50))).toThrow(/chưa nối/); expect(() => planRoutes(p, null, at(1))).toThrow()
    const s = planRoutes(p, at(0.1), at(0.3))[0]; expect(s.costVnd).toBe(0); expect(s.km).toBeCloseTo(0.2, 6)
    let { p: q, id } = net([['Central', 0], ['M', 5], ['Z', 10]])
    q = rail(q, '1', id.Central, id.M).project; q = rail(q, '1', id.M, id.Z).project; q = D.addWalk(q, id.Central, id.Z).project
    const plans = planRoutes(q, at(0), at(10)); expect(plans).toHaveLength(2)
    expect(plans.find(x => x.criteria.includes('cheapest'))).toMatchObject({ costVnd: 0, hops: 0 }); expect(plans.find(x => x.criteria.includes('fastest'))!.hops).toBe(2)
  })
  it('chooses the exact parallel edge that avoids a transfer', () => {
    let { p, id } = net([['Central', 0], ['B', 2], ['C', 4]])
    p = rail(p, '1', id.Central, id.B).project; const two = rail(p, '2', id.Central, id.B); p = rail(two.project, '2', id.B, id.C).project
    const ride = planRoutes(p, at(0), at(4))[0].legs.find(l => l.kind === 'ride')!; expect(ride.hops[0].edgeId).toBe(two.id); expect(ride.hops).toHaveLength(2)
  })
  it('T04 ticket crosses midnight, refuses stale plans, stays frozen', () => {
    const { p, id } = fixture(), r = planRoutes(p, at(-0.5), at(5.2))[0], t0 = Date.parse('2026-12-31T23:50:00+07:00'), t = issueTicket(p, r, ' Trẫm ', t0)
    expect(new Date(t.departAt).toISOString()).toBe('2026-12-31T17:05:00.000Z'); expect(t.arriveAt).toBeCloseTo(planTimes(r, t0).arrive, 0); expect(t.player).toBe('Trẫm')
    expect(() => issueTicket(D.renameStation(p, id.B, 'X'), r, 'a', t0)).toThrow(/thay đổi/); expect(() => { (t.plan.legs as unknown[]).push(1) }).toThrow()
  })
})
describe('time', () => {
  it('V01 cycle wraps at 72 h and is continuous', () => {
    const h = 3600e3; expect(visualPhase(72 * h, 0)).toBe(0); expect(visualPhase(h, 0) * 24 * 60).toBeCloseTo(20); expect(visualPhase(-h, 0)).toBeCloseTo(71 / 72)
    expect(tintAt(0)).toEqual(tintAt(24))
    for (let x = 0; x < 24; x += 0.05) { const a = tintAt(x), b = tintAt(x + 0.05); expect(Math.max(...a.map((v, i) => Math.abs(v - b[i])))).toBeLessThan(5) }
    expect(mapTheme(0).label).not.toBe(mapTheme(12).label)
  })
  it('S02 train stops 30 s and never moves with open doors', () => {
    let stopped = 0, seen = new Set<string>()
    for (let t = 0; t < CYCLE; t += 0.05) { const s = trainAt(t, 2); seen.add(s.phase); if (s.doors > 0) expect(s.position).toBe(0); if (['open', 'dwell', 'close'].includes(s.phase)) stopped += 0.05 }
    expect(stopped).toBeCloseTo(30, 0); expect(seen.size).toBe(6); expect(trainAt(CYCLE + 1, 2).service).toBe(1); expect(trainAt(20, 0).visible).toBe(false)
  })
  it('haversine is sane', () => { expect(haversineKm({ lng: 105.85, lat: 21.03 }, { lng: 106.7, lat: 10.78 })).toBeGreaterThan(1130); expect(CONFIG.TRAIN.open + CONFIG.TRAIN.dwell + CONFIG.TRAIN.close).toBe(30) })
})
