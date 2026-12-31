import { CONFIG } from '../data/config'
import { allocateColor, colorName, normalizeHex } from './colors'
import { DomainError, type IdentifierType, type Line, type Project, type Status } from './types'

export const newId = (p: string) => `${p}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`
export function createProject(name: string, now = Date.now()): Project {
  const n = name.trim().normalize('NFC'); if (!n) throw new DomainError('NAME', 'Hãy đặt tên cho map.')
  return { id: newId('map'), name: n, createdAt: now, updatedAt: now, schemaVersion: CONFIG.SCHEMA_VERSION, revision: 0, identifierMode: null, stations: [], lines: [], railEdges: [], walkEdges: [], floors: [], colorLedger: {}, camera2D: null }
}
const commit = (p: Project, patch: Partial<Project>): Project => ({ ...p, ...patch, revision: p.revision + 1, updatedAt: Date.now() })
const station = (p: Project, id: string) => { const s = p.stations.find(x => x.id === id); if (!s) throw new DomainError('REF', 'Không tìm thấy ga.'); return s }
export const samePair = (e: { a: string; b: string }, a: string, b: string) => (e.a === a && e.b === b) || (e.a === b && e.b === a)

export const lineLabel = (l: Line) => l.identifierType === 'number' ? `Line ${l.identifier}` : `${colorName(l.identifier)} Line`
export const linesAt = (p: Project, stationId: string): Line[] => {
  const ids = new Set(p.railEdges.filter(e => e.a === stationId || e.b === stationId).map(e => e.lineId))
  return p.lines.filter(l => ids.has(l.id))
}

/** Location must already be validated by the map adapter (Vietnam boundary and water). */
export function addStation(p: Project, name: string, lng: number, lat: number) {
  const n = name.trim().normalize('NFC'); if (!n) throw new DomainError('NAME', 'Ga cần có tên.')
  if (![lng, lat].every(Number.isFinite)) throw new DomainError('GEO', 'Tọa độ không hợp lệ.')
  const id = newId('st')
  return { project: commit(p, { stations: [...p.stations, { id, name: n, lng, lat, status: null, defaultFloor: null }] }), id }
}
export function renameStation(p: Project, id: string, name: string) {
  const n = name.trim().normalize('NFC'); if (!n) throw new DomainError('NAME', 'Ga cần có tên.'); station(p, id)
  return commit(p, { stations: p.stations.map(s => s.id === id ? { ...s, name: n } : s) })
}
export function canonicalIdentifier(type: IdentifierType, raw: string): string {
  if (type === 'color') { const h = normalizeHex(raw); if (!h) throw new DomainError('IDENT', 'Màu không hợp lệ.'); return h }
  if (!/^\s*0*[1-9]\d{0,5}\s*$/.test(raw)) throw new DomainError('IDENT', 'Số tuyến phải là số nguyên dương.')
  return String(parseInt(raw, 10))
}
/** Finds or creates the line inside the same transaction, so cancelling leaves nothing behind. */
export function addRail(p: Project, type: IdentifierType, rawIdentifier: string, a: string, b: string, rng?: () => number) {
  station(p, a); station(p, b)
  if (a === b) throw new DomainError('LOOP', 'Hãy chọn hai ga khác nhau.')
  if (p.identifierMode && p.identifierMode !== type) throw new DomainError('MODE', 'Map này đã chọn hệ nhận diện khác.')
  const identifier = canonicalIdentifier(type, rawIdentifier)
  let line = p.lines.find(l => l.identifierType === type && l.identifier === identifier)
  let { lines, colorLedger } = p
  if (!line) {
    let displayColor = identifier
    if (type === 'number') {
      displayColor = colorLedger[identifier] ?? allocateColor(Object.values(colorLedger), rng)
      colorLedger = { ...colorLedger, [identifier]: displayColor }
    }
    line = { id: newId('ln'), identifierType: type, identifier, displayColor }; lines = [...lines, line]
  }
  const lineId = line.id
  if (p.railEdges.some(e => e.lineId === lineId && samePair(e, a, b))) throw new DomainError('DUP', `${lineLabel(line)} đã nối hai ga này.`)
  const id = newId('re')
  const floors = [...p.floors]
  for (const s of [a, b]) if (!floors.some(f => f.stationId === s && f.lineId === lineId)) floors.push({ stationId: s, lineId, floor: null })
  return { project: commit(p, { identifierMode: type, lines, colorLedger, floors, railEdges: [...p.railEdges, { id, lineId, a, b }] }), id, lineId }
}
export function addWalk(p: Project, a: string, b: string) {
  station(p, a); station(p, b)
  if (a === b) throw new DomainError('LOOP', 'Hãy chọn hai ga khác nhau.')
  if (p.walkEdges.some(e => samePair(e, a, b))) throw new DomainError('DUP', 'Hai ga này đã có đường đi bộ.')
  const id = newId('we')
  return { project: commit(p, { walkEdges: [...p.walkEdges, { id, a, b }] }), id }
}
const pruneFloors = (p: Project) => p.floors.filter(f => p.railEdges.some(e => e.lineId === f.lineId && (e.a === f.stationId || e.b === f.stationId)))

export interface LineBreak { lineId: string; label: string; components: string[][] }
export interface DeleteResult { project: Project; breaks: LineBreak[]; emptied: string[]; orphans: string[] }
function deletion(before: Project, next: Project): DeleteResult {
  const pruned = { ...next, floors: pruneFloors(next) }
  const breaks: LineBreak[] = [], emptied: string[] = []
  const alive = new Set(next.stations.map(s => s.id))
  for (const l of before.lines) {
    const had = before.railEdges.filter(e => e.lineId === l.id).length, has = next.railEdges.filter(e => e.lineId === l.id).length
    if (had === has) continue
    if (!has) { emptied.push(l.id); continue }
    const now = components(next, l.id, [...alive])
    for (const old of components(before, l.id)) {
      const survivors = new Set(old.filter(s => alive.has(s)))
      const parts = now.map(c => c.filter(s => survivors.has(s))).filter(c => c.length)
      if (parts.length > 1) breaks.push({ lineId: l.id, label: lineLabel(l), components: parts })
    }
  }
  const orphans = next.stations.filter(s => linesAt(before, s.id).length && !linesAt(next, s.id).length).map(s => s.id)
  return { project: commit(before, { ...pruned }), breaks, emptied, orphans }
}
export function deleteRail(p: Project, edgeId: string) {
  if (!p.railEdges.some(e => e.id === edgeId)) throw new DomainError('REF', 'Đoạn này không còn tồn tại.')
  return deletion(p, { ...p, railEdges: p.railEdges.filter(e => e.id !== edgeId) })
}
export function deleteWalk(p: Project, edgeId: string) {
  if (!p.walkEdges.some(e => e.id === edgeId)) throw new DomainError('REF', 'Đường đi bộ này không còn tồn tại.')
  return deletion(p, { ...p, walkEdges: p.walkEdges.filter(e => e.id !== edgeId) })
}
export function deleteStation(p: Project, id: string) {
  station(p, id); const keep = (e: { a: string; b: string }) => e.a !== id && e.b !== id
  return deletion(p, { ...p, stations: p.stations.filter(s => s.id !== id), railEdges: p.railEdges.filter(keep), walkEdges: p.walkEdges.filter(keep) })
}
/** Connected components of one line. Extra stations are added as singletons when unserved. */
export function components(p: Project, lineId: string, include: string[] = []): string[][] {
  const adj = new Map<string, string[]>(include.map(s => [s, []]))
  for (const e of p.railEdges) if (e.lineId === lineId) for (const [x, y] of [[e.a, e.b], [e.b, e.a]]) adj.set(x, [...(adj.get(x) ?? []), y])
  const seen = new Set<string>(), out: string[][] = []
  for (const s of adj.keys()) {
    if (seen.has(s)) continue
    const stack = [s], c: string[] = []; seen.add(s)
    while (stack.length) { const x = stack.pop()!; c.push(x); for (const y of adj.get(x)!) if (!seen.has(y)) { seen.add(y); stack.push(y) } }
    out.push(c)
  }
  return out
}
export const splitLines = (p: Project): LineBreak[] => p.lines.map(l => ({ lineId: l.id, label: lineLabel(l), components: components(p, l.id) })).filter(x => x.components.length > 1)

export const floorValid = (status: Status | null, f: number | null) =>
  f !== null && Number.isInteger(f) && Math.abs(f) <= CONFIG.FLOOR_MAX && (status === 'ground' ? f === 0 : status === 'sky' ? f > 0 : status === 'underground' ? f < 0 : false)
export const floorLabel = (f: number | null) => f === null ? '—' : f === 0 ? 'G' : f < 0 ? `B${-f}` : `L${f}`
export const floorOptions = (s: Status | null) => s === 'ground' ? [0] : s ? Array.from({ length: CONFIG.FLOOR_MAX }, (_, i) => s === 'sky' ? i + 1 : -(i + 1)) : []

export function setStatus(p: Project, id: string, status: Status) {
  station(p, id)
  return commit(p, {
    stations: p.stations.map(s => s.id === id ? { ...s, status, defaultFloor: floorValid(status, s.defaultFloor) ? s.defaultFloor : null } : s),
    floors: p.floors.map(f => f.stationId === id && !floorValid(status, f.floor) ? { ...f, floor: null } : f),
  })
}
/** lineId null sets the platform floor of a station that no line serves yet. */
export function setFloor(p: Project, id: string, lineId: string | null, floor: number) {
  const s = station(p, id)
  if (!gates(p).g1) throw new DomainError('GATE', 'Cần đặt trạng thái cho mọi ga trước.')
  if (!floorValid(s.status, floor)) throw new DomainError('FLOOR', 'Tầng không hợp trạng thái ga.')
  if (lineId === null) return commit(p, { stations: p.stations.map(x => x.id === id ? { ...x, defaultFloor: floor } : x) })
  if (!p.floors.some(f => f.stationId === id && f.lineId === lineId)) throw new DomainError('REF', 'Tuyến không đi qua ga này.')
  return commit(p, { floors: p.floors.map(f => f.stationId === id && f.lineId === lineId ? { ...f, floor } : f) })
}
export const floorOf = (p: Project, stationId: string, lineId: string) => p.floors.find(f => f.stationId === stationId && f.lineId === lineId)?.floor ?? null
export const stationFloorsDone = (p: Project, id: string) => {
  const s = station(p, id), ls = linesAt(p, id)
  return ls.length ? ls.every(l => floorValid(s.status, floorOf(p, id, l.id))) : floorValid(s.status, s.defaultFloor)
}
export function gates(p: Project) {
  const noStatus = p.stations.filter(s => !s.status).map(s => s.id)
  const g1 = p.stations.length > 0 && !noStatus.length
  const noFloor = p.stations.filter(s => !stationFloorsDone(p, s.id)).map(s => s.id)
  return { g1, g2: g1 && !noFloor.length, noStatus, noFloor }
}
export const stationFloorList = (p: Project, id: string): number[] => {
  const ls = linesAt(p, id), s = station(p, id)
  const f = ls.length ? ls.map(l => floorOf(p, id, l.id)) : [s.defaultFloor]
  return [...new Set(f.filter((x): x is number => x !== null))].sort((a, b) => b - a)
}

/** Structural check for loaded or imported JSON. Rejects dangling references instead of repairing silently. */
export function parseProject(raw: unknown): Project {
  const p = raw as Project, bad = (m: string) => new DomainError('SCHEMA', `Dữ liệu map không hợp lệ: ${m}.`)
  if (!p || typeof p !== 'object') throw bad('sai định dạng')
  if (p.schemaVersion !== CONFIG.SCHEMA_VERSION) throw bad(`phiên bản ${p.schemaVersion} chưa được hỗ trợ`)
  if (typeof p.id !== 'string' || typeof p.name !== 'string' || !p.colorLedger) throw bad('thiếu thông tin map')
  for (const k of ['stations', 'lines', 'railEdges', 'walkEdges', 'floors'] as const) if (!Array.isArray(p[k])) throw bad(`thiếu ${k}`)
  const st = new Set(p.stations.map(s => s.id)), ln = new Set(p.lines.map(l => l.id))
  if (p.stations.some(s => typeof s.name !== 'string' || !Number.isFinite(s.lat) || !Number.isFinite(s.lng))) throw bad('ga lỗi')
  if (p.lines.some(l => !normalizeHex(String(l.displayColor)))) throw bad('màu tuyến lỗi')
  if ([...p.railEdges, ...p.walkEdges].some(e => !st.has(e.a) || !st.has(e.b) || e.a === e.b) || p.railEdges.some(e => !ln.has(e.lineId))) throw bad('kết nối trỏ tới ga hoặc tuyến không tồn tại')
  return p
}
