import { CONFIG } from '../data/config'
import { haversineKm, type LngLat } from '../domain/geo'
import { floorOf, lineLabel } from '../domain/project'
import { DomainError, type Project, type Station } from '../domain/types'

export interface Hop { edgeId: string; fromId: string; toId: string; from: string; to: string; km: number; seconds: number; costVnd: number }
export type Leg =
  | { kind: 'access' | 'egress' | 'direct'; from: string; to: string; km: number; seconds: number; costVnd: 0 }
  | { kind: 'walk'; edgeId: string; from: string; to: string; km: number; seconds: number; costVnd: 0 }
  | { kind: 'transfer'; from: string; to: string; km: 0; seconds: number; costVnd: 0 }
  | { kind: 'ride'; lineId: string; label: string; color: string; from: string; to: string; fromFloor: number | null; toFloor: number | null; hops: Hop[]; km: number; seconds: number; costVnd: number }
export type Criterion = 'fastest' | 'cheapest' | 'transfers'
export interface RoutePlan {
  projectId: string; revision: number; criteria: Criterion[]; legs: Leg[]
  km: number; seconds: number; costVnd: number; hops: number; transfers: number
  originStation: string; destinationStation: string; path: LngLat[]
}
const walkS = (km: number) => km / CONFIG.WALK_KMH * 3600
const railS = (km: number) => km / CONFIG.RAIL_KMH * 3600 + CONFIG.DWELL_PER_HOP_S
export const isCentral = (s: Station) => s.name.normalize('NFC').toLowerCase().includes('central')
export const nearest = (list: Station[], p: LngLat) =>
  [...list].sort((a, b) => (a.id < b.id ? -1 : 1)).reduce<{ s: Station; km: number } | null>((m, s) => { const km = haversineKm(s, p); return !m || km < m.km ? { s, km } : m }, null)

export function checkOrigin(p: Project, origin: LngLat | null) {
  const c = p.stations.filter(isCentral)
  if (!p.stations.length) throw new DomainError('NO_STATIONS', 'Map chưa có ga nào.')
  if (!c.length) throw new DomainError('NO_CENTRAL', 'Cần ít nhất một ga có chữ “Central” trong tên.')
  if (!origin) return null
  const n = nearest(c, origin)!
  if (n.km > CONFIG.CENTRAL_RADIUS_KM) throw new DomainError('RADIUS', `Điểm đi cách ${n.s.name} ${n.km.toFixed(1)} km, quá giới hạn ${CONFIG.CENTRAL_RADIUS_KM} km.`)
  return n
}

interface Step { type: 'rail' | 'walk'; edgeId: string; lineId: string | null; from: string; to: string; km: number }
interface State { station: string; line: string | null; ridden: boolean; cost: number[]; prev: State | null; step: Step | null; seq: number }
const less = (a: State, b: State) => { for (let i = 0; i < 3; i++) if (a.cost[i] !== b.cost[i]) return a.cost[i] < b.cost[i]; return a.seq < b.seq }
class Heap {
  h: State[] = []
  push(s: State) { const h = this.h; let i = h.push(s) - 1; while (i) { const p = (i - 1) >> 1; if (!less(h[i], h[p])) break;[h[i], h[p]] = [h[p], h[i]]; i = p } }
  pop() {
    const h = this.h, top = h[0], last = h.pop()
    if (h.length && last) { h[0] = last; for (let i = 0; ;) { let m = i; for (const c of [2 * i + 1, 2 * i + 2]) if (c < h.length && less(h[c], h[m])) m = c; if (m === i) break;[h[i], h[m]] = [h[m], h[i]]; i = m } }
    return top as State | undefined
  }
}
/** Dijkstra over (station, active line, has ridden); each transition keeps its exact edge ID. */
function search(p: Project, from: string, to: string, c: Criterion): Step[] | null {
  const pos = new Map(p.stations.map(s => [s.id, s])), adj = new Map<string, Step[]>(p.stations.map(s => [s.id, []]))
  const add = (type: 'rail' | 'walk', e: { id: string; a: string; b: string }, lineId: string | null) => {
    const km = haversineKm(pos.get(e.a)!, pos.get(e.b)!)
    adj.get(e.a)!.push({ type, edgeId: e.id, lineId, from: e.a, to: e.b, km }); adj.get(e.b)!.push({ type, edgeId: e.id, lineId, from: e.b, to: e.a, km })
  }
  p.railEdges.forEach(e => add('rail', e, e.lineId)); p.walkEdges.forEach(e => add('walk', e, null))
  adj.forEach(l => l.sort((a, b) => (a.edgeId < b.edgeId ? -1 : 1)))
  const heap = new Heap(), done = new Set<string>(); let seq = 0
  heap.push({ station: from, line: null, ridden: false, cost: [0, 0, 0], prev: null, step: null, seq })
  for (let s = heap.pop(); s; s = heap.pop()) {
    const k = `${s.station}|${s.line}|${s.ridden}`; if (done.has(k)) continue; done.add(k)
    if (s.station === to) { const out: Step[] = []; for (let x: State | null = s; x?.step; x = x.prev) out.unshift(x.step); return out }
    for (const e of adj.get(s.station)!) {
      const rail = e.type === 'rail', change = rail && s.ridden && s.line !== e.lineId
      const sec = rail ? railS(e.km) + (s.line && s.line !== e.lineId ? CONFIG.LINE_CHANGE_S : 0) : walkS(e.km)
      const fare = rail ? CONFIG.FARE_PER_HOP_VND : 0, tr = change ? 1 : 0
      const d = c === 'fastest' ? [sec, tr, fare] : c === 'cheapest' ? [fare, sec, tr] : [tr, sec, fare]
      heap.push({ station: e.to, line: rail ? e.lineId : null, ridden: s.ridden || rail, cost: s.cost.map((v, i) => v + d[i]), prev: s, step: e, seq: ++seq })
    }
  }
  return null
}
const freeze = <T,>(o: T): T => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(freeze) } return o }

export function planRoutes(p: Project, origin: LngLat | null, dest: LngLat | null): RoutePlan[] {
  checkOrigin(p, origin)
  if (!origin || !dest) throw new DomainError('ENDPOINTS', 'Hãy chọn cả điểm đi và điểm đến trên bản đồ.')
  const a = nearest(p.stations, origin)!, b = nearest(p.stations, dest)!
  const finish = (legs: Leg[], path: LngLat[], criteria: Criterion[]): RoutePlan => {
    const rides = legs.filter(l => l.kind === 'ride'), sum = (k: 'km' | 'seconds' | 'costVnd') => legs.reduce((t, l) => t + l[k], 0)
    return freeze({ projectId: p.id, revision: p.revision, criteria, legs, km: sum('km'), seconds: sum('seconds'), costVnd: sum('costVnd'), hops: rides.reduce((t, r) => t + r.hops.length, 0), transfers: Math.max(0, rides.length - 1), originStation: a.s.name, destinationStation: b.s.name, path })
  }
  if (a.s.id === b.s.id) {
    const km = haversineKm(origin, dest)
    return [finish([{ kind: 'direct', from: 'Điểm đi', to: 'Điểm đến', km, seconds: walkS(km), costVnd: 0 }], [origin, dest], ['fastest', 'cheapest', 'transfers'])]
  }
  const name = new Map(p.stations.map(s => [s.id, s.name])), pos = new Map(p.stations.map(s => [s.id, s])), line = new Map(p.lines.map(l => [l.id, l]))
  const found = new Map<string, { steps: Step[]; criteria: Criterion[] }>()
  for (const c of ['fastest', 'cheapest', 'transfers'] as Criterion[]) {
    const steps = search(p, a.s.id, b.s.id, c)
    if (!steps) throw new DomainError('NO_ROUTE', `Mạng hiện chưa nối ${a.s.name} với ${b.s.name}.`)
    const key = steps.map(s => s.edgeId).join('>'); found.get(key)?.criteria.push(c) ?? found.set(key, { steps, criteria: [c] })
  }
  return [...found.values()].map(({ steps, criteria }) => {
    const legs: Leg[] = [{ kind: 'access', from: 'Điểm đi', to: a.s.name, km: a.km, seconds: walkS(a.km), costVnd: 0 }]
    for (const s of steps) {
      const from = name.get(s.from)!, to = name.get(s.to)!, last = legs.at(-1)!
      if (s.type === 'walk') { legs.push({ kind: 'walk', edgeId: s.edgeId, from, to, km: s.km, seconds: walkS(s.km), costVnd: 0 }); continue }
      const hop: Hop = { edgeId: s.edgeId, fromId: s.from, toId: s.to, from, to, km: s.km, seconds: railS(s.km), costVnd: CONFIG.FARE_PER_HOP_VND }
      if (last.kind === 'ride' && last.lineId === s.lineId) {
        last.hops.push(hop); last.to = to; last.toFloor = floorOf(p, s.to, s.lineId); last.km += hop.km; last.seconds += hop.seconds; last.costVnd += hop.costVnd; continue
      }
      if (last.kind === 'ride') legs.push({ kind: 'transfer', from, to: from, km: 0, seconds: CONFIG.LINE_CHANGE_S, costVnd: 0 })
      const l = line.get(s.lineId!)!
      legs.push({ kind: 'ride', lineId: l.id, label: lineLabel(l), color: l.displayColor, from, to, fromFloor: floorOf(p, s.from, l.id), toFloor: floorOf(p, s.to, l.id), hops: [hop], km: hop.km, seconds: hop.seconds, costVnd: hop.costVnd })
    }
    legs.push({ kind: 'egress', from: b.s.name, to: 'Điểm đến', km: b.km, seconds: walkS(b.km), costVnd: 0 })
    return finish(legs, [origin, a.s, ...steps.map(s => pos.get(s.to)!), dest].map(q => ({ lng: q.lng, lat: q.lat })), criteria)
  })
}
export const planTimes = (plan: RoutePlan, at: number) => { const depart = at + CONFIG.DEPART_AFTER_MIN * 60_000; return { depart, arrive: depart + plan.seconds * 1000 } }

export interface Ticket { id: string; issuedAt: number; departAt: number; arriveAt: number; player: string; projectName: string; plan: RoutePlan }
export function issueTicket(p: Project, plan: RoutePlan, player: string, at: number): Ticket {
  if (plan.projectId !== p.id || plan.revision !== p.revision) throw new DomainError('STALE', 'Mạng đã thay đổi sau khi tìm đường. Hãy tìm lại trước khi xuất vé.')
  const n = player.trim(); if (!n) throw new DomainError('PLAYER', 'Hãy nhập tên người đi.')
  const t = planTimes(plan, at)
  return freeze({ id: `MS-${at.toString(36).toUpperCase()}-${crypto.randomUUID().slice(0, 4).toUpperCase()}`, issuedAt: at, departAt: t.depart, arriveAt: t.arrive, player: n, projectName: p.name, plan: structuredClone(plan) })
}
