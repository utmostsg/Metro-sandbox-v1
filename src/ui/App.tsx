import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { ArrowLeft, Box, Download, Lock, Map as MapIcon, Smartphone, Table2, Upload, Waypoints } from 'lucide-react'
import { CONFIG } from '../data/config'
import { backup, cancelTool, closeProject, deleteProject, get, openProject, set, startTool, toast, useStore, type Tool } from '../data/store'
import { createProject, gates, newId, parseProject } from '../domain/project'
import { REDUCED } from '../data/embedded'
import { useArchiveFile } from '../map/archive'
import { MapView } from '../map/MapView'
import { SchematicView } from '../schematic/SchematicView'
import { fmtDate, mapTheme, now, visualPhase } from '../time/clock'
import { AddPath, Confirm, Diagnostics, Directory, gateText, NameStation, NewConnection, Panel, SelectionPanel } from './Panels'
import { Phone } from './Phone'
import { shellStyle, useViewport } from './viewport'
const Station3D = lazy(() => import('../station3d/Station3D'))
/** Dev builds accept ?hour=0..24 to preview a visual hour. */
const forced = import.meta.env.DEV ? new URLSearchParams(location.search).get('hour') : null
function useTheme() {
  const anchor = useStore(s => s.settings.anchorMs), calc = () => mapTheme(forced !== null ? Number(forced) : visualPhase(now(), anchor) * 24), [t, setT] = useState(calc)
  useEffect(() => { const on = () => { if (!document.hidden) setT(calc()) }; const i = setInterval(on, CONFIG.TINT_REFRESH_MS); document.addEventListener('visibilitychange', on); return () => { clearInterval(i); document.removeEventListener('visibilitychange', on) } }, [anchor])
  return t
}
export function App() {
  const v = useViewport(), theme = useTheme(), project = useStore(s => s.project), view = useStore(s => s.view), message = useStore(s => s.toast)
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key !== 'Escape') return; const s = get(); if (s.tool !== 'idle') cancelTool(); else if (s.configuring) set({ configuring: false }); else if (s.selection) set({ selection: null }); else if (s.panel !== 'none') set({ panel: 'none' }) }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [])
  const in3d = !!project && view === '3d'
  return <div className="shell" data-short={v.height < 460 || undefined} data-night={theme.night || undefined} data-rotated={v.rotated || undefined} style={shellStyle(v)}>
    <MapView theme={theme} size={`${v.width}x${v.height}`} hidden={in3d || (!!project && view === 'schematic')} />
    {project && view === 'schematic' && <SchematicView width={v.width} height={v.height} />}
    {!project ? <Library /> : in3d ? <Suspense fallback={<p className="loading" role="status">Đang mở sân ga…</p>}><Station3D size={`${v.width}x${v.height}`} night={theme.night} /></Suspense> : <Hud hour={theme.hour} />}
    {message && <p className={`toast ${message.kind}`} role="status">{message.text}</p>}
  </div>
}
export const Credit = () => <p className="credit">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>, <a href="https://protomaps.com" target="_blank" rel="noreferrer">Protomaps</a></p>
function Library() {
  const index = useStore(s => s.index), error = useStore(s => s.saveError), [name, setName] = useState(''), [ask, setAsk] = useState<{ id: string; name: string } | null>(null), file = useRef<HTMLInputElement>(null)
  const load = async (f?: File) => { if (!f) return; try { openProject({ ...parseProject(JSON.parse(await f.text())), id: newId('map') }) } catch (e) { toast(e instanceof SyntaxError ? 'File không phải bản sao lưu map.' : (e as Error).message, 'warn') } if (file.current) file.current.value = '' }
  return <><main className="library"><h1>{CONFIG.GAME_NAME}</h1><form onSubmit={e => { e.preventDefault(); if (name.trim()) openProject(createProject(name)) }}><label>Tên map mới<input value={name} maxLength={60} onChange={e => setName(e.target.value)} autoComplete="off" /></label><button className="primary" disabled={!name.trim()}>New Map</button></form>
    {error && <p className="bad" role="alert">{error}</p>}
    <ul className="maps">{index.map(m => <li key={m.id}><button className="open" onClick={() => openProject(m.id)}><b>{m.name}</b><small>{m.stations} ga, {m.lines} tuyến, sửa {fmtDate(m.updatedAt)}</small></button><button onClick={() => setAsk(m)} aria-label={`Delete ${m.name}`}>Delete</button></li>)}</ul>
    <button className="quiet" onClick={() => file.current?.click()}><Upload size={15} /> Mở bản sao lưu</button><input ref={file} type="file" accept=".json" hidden onChange={e => void load(e.target.files?.[0])} />{REDUCED && <DetailMap />}</main><Credit />
    {ask && <Confirm title={`Xóa map ${ask.name}?`} text="Mọi ga và tuyến trong map này sẽ mất, không khôi phục được." action="Delete" onNo={() => setAsk(null)} onYes={() => { deleteProject(ask.id); setAsk(null) }} />}</>
}
/** The single-file and Pages builds carry a reduced map; the full archive can be opened from disk for the session. */
function DetailMap() {
  const ref = useRef<HTMLInputElement>(null), [zoom, setZoom] = useState(0)
  const load = async (f?: File) => { if (!f) return; try { setZoom(await useArchiveFile(f)); toast('Đã nạp bản đồ chi tiết.') } catch (e) { toast((e as Error).message, 'warn') } }
  return <div><button className="quiet" onClick={() => ref.current?.click()}><MapIcon size={15} /> Nạp bản đồ chi tiết</button><p className="hint">{zoom >= 14 ? 'Đang dùng bản đồ chi tiết.' : 'Đang dùng bản đồ thu gọn: thiếu phố nhỏ, và suối nhỏ có thể không bị chặn khi đặt ga.'}</p><input ref={ref} type="file" accept=".pmtiles" hidden onChange={e => void load(e.target.files?.[0])} /></div>
}
const TOOLS: [Tool, string][] = [['station', 'New Station'], ['rail', 'New Connection'], ['walk', 'Add Path']]
function Hud({ hour }: { hour: number }) {
  const p = useStore(s => s.project)!, view = useStore(s => s.view), tool = useStore(s => s.tool), panel = useStore(s => s.panel), save = useStore(s => s.save), err = useStore(s => s.saveError), sel = useStore(s => s.selection), g = gates(p)
  const go3d = () => g.g2 ? set({ view: '3d', station3d: sel?.type === 'station' ? sel.id : p.stations[0].id, panel: 'none', tool: 'idle' }) : toast(`3D View đang khóa. ${gateText(p)}.`, 'warn')
  const flat = (v: 'map' | 'schematic') => { cancelTool(); set({ view: v, ...(v === 'schematic' && get().panel === 'phone' ? { panel: 'none' as const } : {}) }) }
  const hh = Math.floor(hour), mm = Math.floor((hour % 1) * 60)
  return <><header className="top"><button className="icon" onClick={closeProject} aria-label="Về danh sách map"><ArrowLeft size={19} /></button><div className="title"><b>{p.name}</b><small className={save === 'error' ? 'bad' : ''}>{save === 'saving' ? 'Saving' : save === 'error' ? `Chưa lưu. ${err}` : 'Saved'}</small></div><button className="icon" onClick={backup} aria-label="Tải bản sao lưu" title="Tải bản sao lưu"><Download size={17} /></button></header>
    <nav className="views" aria-label="Chế độ xem"><button aria-pressed={view === 'map'} onClick={() => flat('map')}><MapIcon size={16} /> Map</button><button aria-pressed={view === 'schematic'} onClick={() => flat('schematic')}><Waypoints size={16} /> Schematic</button><button aria-pressed={false} aria-disabled={!g.g2} title={gateText(p)} onClick={go3d}>{g.g2 ? <Box size={16} /> : <Lock size={15} />} 3D View</button><i /><button aria-pressed={panel === 'directory'} onClick={() => { cancelTool(); set({ panel: panel === 'directory' ? 'none' : 'directory', selection: null }) }}><Table2 size={16} /> Directory</button><button aria-pressed={panel === 'phone'} onClick={() => { cancelTool(); set({ view: 'map', panel: panel === 'phone' ? 'none' : 'phone', selection: null }) }}><Smartphone size={16} /> Phone</button></nav>
    {/* The tool strip is itself a line diagram: two solid stops and a dashed walking leg. */}
    {view === 'map' && <div className="tools" role="toolbar" aria-label="Công cụ">{TOOLS.map(([t, l]) => <button key={t} data-tool={t} aria-pressed={tool === t} disabled={t !== 'station' && p.stations.length < 2} onClick={() => tool === t ? cancelTool() : startTool(t)}><i />{l}</button>)}</div>}
    <Diagnostics />
    {tool === 'station' ? <NameStation /> : tool === 'rail' ? <NewConnection /> : tool === 'walk' ? <AddPath /> : panel === 'directory' ? <Panel title="Directory" onClose={() => set({ panel: 'none' })}><Directory /></Panel> : panel === 'phone' ? null : <SelectionPanel />}
    {panel === 'phone' && <Phone />}
    <footer className="foot"><span title="Đồng hồ hình ảnh, 72 giờ thật là một ngày trong game">Game day {String(hh).padStart(2, '0')}:{String(mm).padStart(2, '0')}</span><Credit /></footer></>
}
