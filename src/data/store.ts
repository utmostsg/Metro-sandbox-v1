import { useSyncExternalStore } from 'react'
import { CONFIG } from './config'
import { loadProject, projectKey, readRoot, removeProject, saveProject, saveSettings, type IndexEntry, type Settings } from './storage'
import type { LngLat } from '../domain/geo'
import type { DeleteResult } from '../domain/project'
import type { Camera2D, Project } from '../domain/types'
import type { RoutePlan } from '../trip/route'

export type Tool = 'idle' | 'station' | 'rail' | 'walk' | 'from' | 'to'
export type View = 'map' | 'schematic' | '3d'
export type Selection = { type: 'station' | 'rail' | 'walk'; id: string } | { type: 'choose'; ids: string[] } | null
export interface State {
  index: IndexEntry[]; settings: Settings; project: Project | null
  save: 'saved' | 'saving' | 'error'; saveError: string
  view: View; tool: Tool; selection: Selection; configuring: boolean
  panel: 'none' | 'directory' | 'phone'
  pick: { a: string | null; b: string | null }
  draftPoint: (LngLat & { state: 'checking' | 'ok' | 'bad'; message?: string }) | null
  from: LngLat | null; to: LngLat | null; plans: RoutePlan[]; planIndex: number
  toast: { text: string; kind: 'info' | 'warn' } | null
  focus: { lng: number; lat: number; n: number } | null
  station3d: string | null
}
const session = { view: 'map', tool: 'idle', selection: null, configuring: false, panel: 'none', pick: { a: null, b: null }, draftPoint: null, from: null, to: null, plans: [], planIndex: 0, station3d: null } satisfies Partial<State>
const initial = (): State => {
  const base = { project: null, save: 'saved' as const, saveError: '', toast: null, focus: null, ...session }
  try { const r = readRoot(); return { ...base, index: r.projects, settings: r.settings } }
  catch { return { ...base, index: [], settings: { playerName: '', anchorMs: 0, muted: false, volume: 0.6 }, save: 'error', saveError: 'Trình duyệt đang chặn bộ nhớ cục bộ. Map sẽ không được lưu.' } }
}
let state = initial()
const subs = new Set<() => void>()
export const get = () => state
export const set = (patch: Partial<State>) => { state = { ...state, ...patch }; subs.forEach(f => f()) }
export const useStore = <T,>(sel: (s: State) => T): T => useSyncExternalStore(f => (subs.add(f), () => void subs.delete(f)), () => sel(state))

let timer = 0, toastTimer = 0
export const toast = (text: string, kind: 'info' | 'warn' = 'info') => { clearTimeout(toastTimer); set({ toast: { text, kind } }); toastTimer = window.setTimeout(() => set({ toast: null }), kind === 'warn' ? 7000 : 3200) }
export function flush() {
  clearTimeout(timer); timer = 0
  if (!state.project || state.save === 'saved') return
  try { saveProject(state.project); set({ save: 'saved', saveError: '', index: readRoot().projects }) }
  catch (e) { set({ save: 'error', saveError: (e as Error).name === 'QuotaExceededError' ? 'Bộ nhớ trình duyệt đã đầy.' : 'Không ghi được vào bộ nhớ trình duyệt.' }) }
}
const schedule = () => { clearTimeout(timer); timer = window.setTimeout(flush, CONFIG.AUTOSAVE_MS) }
/** The only way the UI changes a project. */
export function mutate(fn: (p: Project) => Project): boolean {
  if (!state.project) return false
  try { set({ project: fn(state.project), save: 'saving' }); schedule(); return true }
  catch (e) { toast((e as Error).message, 'warn'); return false }
}
export function applyDelete(fn: (p: Project) => DeleteResult) {
  let r: DeleteResult | null = null
  if (!mutate(p => (r = fn(p)).project)) return
  set({ selection: null, configuring: false })
  const d = r! as DeleteResult
  if (d.breaks.length) toast(`${d.breaks.map(b => `${b.label} đứt thành ${b.components.length} phần`).join('. ')}. Reconnect stations.`, 'warn')
  else if (d.emptied.length) toast('Đã xóa. Tuyến không còn đoạn nào.')
  else toast('Đã xóa.')
}
export function saveCamera(camera2D: Camera2D) { if (state.project) { set({ project: { ...state.project, camera2D }, save: 'saving' }); schedule() } }
export function openProject(p: Project | string) {
  try { flush(); const project = typeof p === 'string' ? loadProject(p) : p; set({ ...session, project, save: typeof p === 'string' ? 'saved' : 'saving' }); if (typeof p !== 'string') flush() }
  catch (e) { toast((e as Error).message, 'warn') }
}
export function closeProject() { flush(); if (state.save === 'error') return toast('Map chưa lưu được. Hãy tải bản sao lưu trước khi rời đi.', 'warn'); set({ ...session, project: null }) }
export function deleteProject(id: string) { try { removeProject(id); set({ index: readRoot().projects }) } catch { toast('Không xóa được map.', 'warn') } }
export function setSettings(patch: Partial<Settings>) { set({ settings: { ...state.settings, ...patch } }); try { saveSettings(patch) } catch { /* the save status already reports blocked storage */ } }
export const cancelTool = () => set({ tool: 'idle', pick: { a: null, b: null }, draftPoint: null })
export const startTool = (tool: Tool) => set({ tool, view: 'map', selection: null, configuring: false, pick: { a: null, b: null }, draftPoint: null, panel: tool === 'from' || tool === 'to' ? 'phone' : 'none' })
export const focusOn = (p: LngLat) => set({ view: 'map', focus: { lng: p.lng, lat: p.lat, n: (state.focus?.n ?? 0) + 1 } })
export function pickStation(id: string) {
  const { a, b } = state.pick
  if (a === id) return set({ pick: { a: b, b: null } })
  if (b === id) return set({ pick: { a, b: null } })
  set({ pick: a ? { a, b: id } : { a: id, b } })
}
export function backup() {
  if (!state.project) return
  const u = URL.createObjectURL(new Blob([JSON.stringify(state.project, null, 1)], { type: 'application/json' }))
  Object.assign(document.createElement('a'), { href: u, download: `${state.project.name.replace(/[^\p{L}\p{N}]+/gu, '-')}.metro.json` }).click(); setTimeout(() => URL.revokeObjectURL(u), 5000)
}
if (typeof window !== 'undefined') {
  addEventListener('pagehide', flush); document.addEventListener('visibilitychange', () => { if (document.hidden) flush() })
  // The same map edited in another tab: take that version when nothing here is waiting to be saved.
  addEventListener('storage', e => {
    if (state.project && e.key === projectKey(state.project.id) && e.newValue && state.save === 'saved') { try { set({ project: loadProject(state.project.id) }); toast('Map vừa được cập nhật từ tab khác.') } catch { /* keep the current copy */ } }
    if (e.key === 'metro-sandbox') try { set({ index: readRoot().projects }) } catch { /* ignore */ }
  })
}
