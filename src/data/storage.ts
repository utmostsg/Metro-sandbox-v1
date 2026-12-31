import { CONFIG } from './config'
import { parseProject } from '../domain/project'
import type { Project } from '../domain/types'
import { initialAnchor, now } from '../time/clock'

export interface Settings { playerName: string; anchorMs: number; muted: boolean; volume: number }
export interface IndexEntry { id: string; name: string; updatedAt: number; stations: number; lines: number }
interface Root { schemaVersion: number; projects: IndexEntry[]; settings: Settings }
export const ROOT = 'metro-sandbox', projectKey = (id: string) => `${ROOT}:map:${id}`
const entry = (p: Project): IndexEntry => ({ id: p.id, name: p.name, updatedAt: p.updatedAt, stations: p.stations.length, lines: p.lines.length })

/** An unreadable index is kept under a separate key and rebuilt from the maps, never discarded. */
export function readRoot(s: Storage = localStorage): Root {
  const fresh: Root = { schemaVersion: CONFIG.SCHEMA_VERSION, projects: [], settings: { playerName: '', anchorMs: initialAnchor(now()), muted: false, volume: 0.6 } }
  const raw = s.getItem(ROOT)
  if (raw) {
    try { const r = JSON.parse(raw) as Root; if (Array.isArray(r.projects) && r.settings) return { ...r, settings: { ...fresh.settings, ...r.settings } } } catch { /* rebuilt below */ }
    s.setItem(`${ROOT}:broken:${Date.now()}`, raw)
  }
  for (let i = 0; i < s.length; i++) {
    const k = s.key(i)!; if (!k.startsWith(`${ROOT}:map:`)) continue
    try { fresh.projects.push(entry(parseProject(JSON.parse(s.getItem(k)!)))) } catch { /* left in place */ }
  }
  s.setItem(ROOT, JSON.stringify(fresh)); return fresh
}
export function saveProject(p: Project, s: Storage = localStorage) {
  s.setItem(projectKey(p.id), JSON.stringify(p))
  const r = readRoot(s); s.setItem(ROOT, JSON.stringify({ ...r, projects: [entry(p), ...r.projects.filter(x => x.id !== p.id)] }))
}
export function loadProject(id: string, s: Storage = localStorage): Project {
  const raw = s.getItem(projectKey(id)); if (!raw) throw new Error('Không tìm thấy dữ liệu của map này.')
  return parseProject(JSON.parse(raw))
}
export function removeProject(id: string, s: Storage = localStorage) {
  const r = readRoot(s); s.setItem(ROOT, JSON.stringify({ ...r, projects: r.projects.filter(x => x.id !== id) })); s.removeItem(projectKey(id))
}
export function saveSettings(patch: Partial<Settings>, s: Storage = localStorage) {
  const r = readRoot(s), settings = { ...r.settings, ...patch }; s.setItem(ROOT, JSON.stringify({ ...r, settings })); return settings
}
