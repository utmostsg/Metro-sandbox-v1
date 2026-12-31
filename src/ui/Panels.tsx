import { useEffect, useMemo, useRef, useState } from 'react'
import { applyDelete, cancelTool, focusOn, get, mutate, pickStation, set, startTool, toast, useStore } from '../data/store'
import { allocateColor, colorName, inkOn, PALETTE } from '../domain/colors'
import { haversineKm } from '../domain/geo'
import * as D from '../domain/project'
import type { IdentifierType, Line, Project, Station, Status } from '../domain/types'
import { fmtKm } from '../time/clock'
import { Lock, X } from 'lucide-react'

export const LineTag = ({ line }: { line: Line }) => <span className="linetag"><b style={{ background: line.displayColor, color: inkOn(line.displayColor) }}>{line.identifierType === 'number' ? line.identifier : ''}</b>{line.identifierType === 'number' ? `Line ${line.identifier}` : colorName(line.identifier)}</span>
export const STATUS: Record<Status, string> = { underground: 'Underground', ground: 'Ground', sky: 'Sky' }
const nameOf = (p: Project, id: string | null) => p.stations.find(s => s.id === id)?.name ?? ''
export function Panel({ title, onClose, children }: { title: string; onClose(): void; children: React.ReactNode }) {
  return <section className="panel" aria-label={title}><header><h2>{title}</h2><button className="icon" onClick={onClose} aria-label="Đóng"><X size={18} /></button></header><div className="body">{children}</div></section>
}
export function Confirm({ title, text, action, onYes, onNo }: { title: string; text: string; action: string; onYes(): void; onNo(): void }) {
  const ref = useRef<HTMLButtonElement>(null); useEffect(() => ref.current?.focus(), [])
  return <div className="scrim" onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onNo() } }}><div className="dialog" role="alertdialog" aria-modal="true" aria-label={title}><h2>{title}</h2><p>{text}</p><div className="row end"><button ref={ref} onClick={onNo}>Cancel</button><button className="danger" onClick={onYes}>{action}</button></div></div></div>
}
export function NameStation() {
  const d = useStore(s => s.draftPoint), p = useStore(s => s.project)!, [name, setName] = useState('')
  const input = useRef<HTMLInputElement>(null); useEffect(() => { if (d?.state === 'ok') input.current?.focus() }, [d?.state, d?.lng])
  if (!d) return <Panel title="New Station" onClose={cancelTool}><p>Chạm vào một điểm trên đất liền Việt Nam.</p></Panel>
  const dup = p.stations.some(s => s.name.toLowerCase() === name.trim().normalize('NFC').toLowerCase())
  const create = () => { if (d.state === 'ok' && mutate(q => D.addStation(q, name, d.lng, d.lat).project)) { toast(`Đã đặt ga ${name.trim()}.`); setName(''); set({ draftPoint: null }) } }
  return <Panel title="New Station" onClose={cancelTool}>
    {d.state === 'checking' && <p role="status">Checking… đang kiểm tra ranh giới và mặt nước.</p>}
    {d.state === 'bad' && <p className="bad" role="alert">{d.message}</p>}
    {d.state === 'ok' && <form onSubmit={e => { e.preventDefault(); create() }}><label>Tên ga<input ref={input} value={name} maxLength={80} onChange={e => setName(e.target.value)} autoComplete="off" enterKeyHint="done" /></label>
      {dup && name.trim() && <p className="hint">Đã có ga trùng tên. Vẫn có thể đặt.</p>}
      <div className="row end"><button type="button" onClick={() => set({ draftPoint: null })}>Cancel</button><button className="primary" disabled={!name.trim()}>Place</button></div></form>}
  </Panel>
}
function Ends({ p }: { p: Project }) {
  const { a, b } = useStore(s => s.pick), sel = (v: string | null, k: 'a' | 'b') => <select aria-label={k === 'a' ? 'Ga thứ nhất' : 'Ga thứ hai'} value={v ?? ''} onChange={e => { const id = e.target.value || null; set({ pick: k === 'a' ? { a: id, b: id === b ? null : b } : { a: id === a ? null : a, b: id } }) }}>
    <option value="">Chạm ga trên bản đồ</option>{[...p.stations].sort((x, y) => x.name.localeCompare(y.name, 'vi')).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
  return <div className="ends">{sel(a, 'a')}{sel(b, 'b')}</div>
}
export function NewConnection() {
  const p = useStore(s => s.project)!, { a, b } = useStore(s => s.pick), [mode, setMode] = useState<IdentifierType>(p.identifierMode ?? 'number')
  const [ident, setIdent] = useState(p.lines[0]?.identifier ?? ''), m = p.identifierMode ?? mode
  const next = useMemo(() => { if (m === 'color') return allocateColor(p.lines.map(l => l.identifier), () => 0); let i = 1; while (p.lines.some(l => l.identifier === String(i))) i++; return String(i) }, [p.lines, m])
  const value = ident || next
  const go = () => a && b && mutate(q => D.addRail(q, m, value, a, b).project) && (setIdent(D.canonicalIdentifier(m, value)), toast(`Đã nối ${nameOf(p, a)} với ${nameOf(p, b)}.`), set({ pick: { a: null, b: null } }))
  return <Panel title="New Connection" onClose={cancelTool}><form onSubmit={e => { e.preventDefault(); go() }}>
    {!p.identifierMode && <fieldset><legend>Hệ nhận diện cho cả map, chọn một lần</legend><div className="seg">{(['number', 'color'] as const).map(k => <button type="button" key={k} aria-pressed={m === k} onClick={() => { setMode(k); setIdent('') }}>{k === 'number' ? 'Number' : 'Color'}</button>)}</div></fieldset>}
    <fieldset><legend>Tuyến</legend>
      {p.lines.length > 0 && <div className="lines">{p.lines.map(l => <button type="button" key={l.id} aria-pressed={value === l.identifier} onClick={() => setIdent(l.identifier)}><LineTag line={l} /></button>)}</div>}
      {m === 'number' ? <label>Số tuyến<input inputMode="numeric" value={ident} placeholder={next} onChange={e => setIdent(e.target.value)} /></label>
        : <div className="swatches">{PALETTE.map(([h, n]) => <button type="button" key={h} title={n} aria-label={n} aria-pressed={value.toUpperCase() === h} style={{ background: h }} onClick={() => setIdent(h)} />)}<input type="color" aria-label="Màu khác" value={/^#[0-9a-f]{6}$/i.test(value) ? value : next} onChange={e => setIdent(e.target.value.toUpperCase())} /></div>}
      {m === 'color' && <p className="hint">{colorName(D.canonicalIdentifier('color', /^#[0-9a-f]{6}$/i.test(value) ? value : next))}</p>}
    </fieldset><Ends p={p} />
    <div className="row end"><button type="button" onClick={cancelTool}>Cancel</button><button className="primary" disabled={!a || !b}>Connect</button></div></form></Panel>
}
export function AddPath() {
  const p = useStore(s => s.project)!, { a, b } = useStore(s => s.pick), A = p.stations.find(s => s.id === a), B = p.stations.find(s => s.id === b)
  return <Panel title="Add Path" onClose={cancelTool}><form onSubmit={e => { e.preventDefault(); if (a && b && mutate(q => D.addWalk(q, a, b).project)) { toast('Đã thêm đường đi bộ.'); set({ pick: { a: null, b: null } }) } }}>
    <Ends p={p} />{A && B && <p>🚶 {fmtKm(haversineKm(A, B))} đường chim bay</p>}
    <div className="row end"><button type="button" onClick={cancelTool}>Cancel</button><button className="primary" disabled={!a || !b}>Add Path</button></div></form></Panel>
}
export function SelectionPanel() {
  const s = useStore(x => x.selection), p = useStore(x => x.project)!, configuring = useStore(x => x.configuring), close = () => set({ selection: null, configuring: false })
  if (!s) return null
  const describe = (id: string) => { const r = p.railEdges.find(e => e.id === id), w = p.walkEdges.find(e => e.id === id), e = r ?? w; return e && { e, line: r && p.lines.find(l => l.id === r.lineId) } }
  if (s.type === 'choose') return <Panel title="Chọn đoạn" onClose={close}><p>Nhiều đoạn nằm sát nhau.</p><ul className="list">{s.ids.map(id => { const d = describe(id); return d && <li key={id}><button onClick={() => set({ selection: { type: d.line ? 'rail' : 'walk', id } })}>{d.line ? <LineTag line={d.line} /> : '🚶 Đường đi bộ'}<small>{nameOf(p, d.e.a)} – {nameOf(p, d.e.b)}</small></button></li> })}</ul></Panel>
  if (s.type === 'station') { const st = p.stations.find(x => x.id === s.id); return st ? configuring ? <Configure key={st.id} p={p} st={st} /> : <StationInfo key={st.id} p={p} st={st} close={close} /> : null }
  const d = describe(s.id); if (!d) return null
  const A = p.stations.find(x => x.id === d.e.a)!, B = p.stations.find(x => x.id === d.e.b)!
  return <Panel title={d.line ? 'Connection' : 'Path'} onClose={close}>{d.line ? <LineTag line={d.line} /> : <p>🚶 Đường đi bộ</p>}<p className="strong">{A.name} – {B.name}</p><p>{fmtKm(haversineKm(A, B))}</p>
    <div className="row end"><button className="danger" onClick={() => applyDelete(q => d.line ? D.deleteRail(q, s.id) : D.deleteWalk(q, s.id))}>Delete</button></div></Panel>
}
function StationInfo({ p, st, close }: { p: Project; st: Station; close(): void }) {
  const [ask, setAsk] = useState(false), ls = D.linesAt(p, st.id), walks = p.walkEdges.filter(e => e.a === st.id || e.b === st.id), rails = p.railEdges.filter(e => e.a === st.id || e.b === st.id)
  return <Panel title={st.name} onClose={close}>
    <p>{st.status ? STATUS[st.status] : 'Trạng thái: —'}</p>
    <ul className="plain">{ls.map(l => <li key={l.id}><LineTag line={l} /><span>{D.floorLabel(D.floorOf(p, st.id, l.id))}</span></li>)}{!ls.length && <li>Chưa có tuyến<span>{D.floorLabel(st.defaultFloor)}</span></li>}
      {walks.map(w => <li key={w.id}>🚶 {nameOf(p, w.a === st.id ? w.b : w.a)}</li>)}</ul>
    <div className="row end"><button className="danger" onClick={() => setAsk(true)}>Delete</button><button className="primary" onClick={() => set({ configuring: true })}>View</button></div>
    {ask && <Confirm title={`Xóa ga ${st.name}?`} text={`${rails.length} kết nối và ${walks.length} đường đi bộ của ga cũng bị xóa.`} action="Delete" onNo={() => setAsk(false)} onYes={() => applyDelete(q => D.deleteStation(q, st.id))} />}
  </Panel>
}
export function gateText(p: Project) { const g = D.gates(p); return !p.stations.length ? 'Cần đặt ga đầu tiên' : !g.g1 ? `Cần đặt trạng thái ${g.noStatus.length} ga nữa` : !g.g2 ? `Cần chọn tầng ${g.noFloor.length} ga nữa` : '' }
function Configure({ p, st }: { p: Project; st: Station }) {
  const g = D.gates(p), ls = D.linesAt(p, st.id), [name, setName] = useState(st.name), opts = D.floorOptions(st.status), i = p.stations.findIndex(s => s.id === st.id)
  const jump = (d: number) => { const n = p.stations[(i + d + p.stations.length) % p.stations.length]; set({ selection: { type: 'station', id: n.id } }) }
  const pick = (lineId: string | null, v: number | null) => <select aria-label="Tầng" disabled={!g.g1} value={v ?? ''} onChange={e => mutate(q => D.setFloor(q, st.id, lineId, Number(e.target.value)))}><option value="" disabled>—</option>{opts.map(o => <option key={o} value={o}>{D.floorLabel(o)}</option>)}</select>
  return <Panel title="Station view" onClose={() => set({ configuring: false })}>
    <label>Tên ga<input value={name} maxLength={80} onChange={e => setName(e.target.value)} onBlur={() => { if (!name.trim()) setName(st.name); else if (name.trim() !== st.name) mutate(q => D.renameStation(q, st.id, name)) }} /></label>
    <fieldset><legend>Trạng thái</legend><div className="cut">{(['sky', 'ground', 'underground'] as const).map(k => <button key={k} aria-pressed={st.status === k} onClick={() => mutate(q => D.setStatus(q, st.id, k))}>{STATUS[k]}</button>)}</div></fieldset>
    <fieldset><legend>Tầng</legend>{!g.g1 && <p className="hint"><Lock size={13} /> {gateText(p)}</p>}
      <ul className="plain">{ls.map(l => <li key={l.id}><LineTag line={l} />{pick(l.id, D.floorOf(p, st.id, l.id))}</li>)}{!ls.length && <li>Sân ga chưa có tuyến{pick(null, st.defaultFloor)}</li>}</ul></fieldset>
    <div className="row"><button onClick={() => jump(-1)}>‹ Ga trước</button><button onClick={() => jump(1)}>Ga sau ›</button></div>
    <button className="primary wide" disabled={!g.g2} onClick={() => set({ view: '3d', station3d: st.id })}>{g.g2 ? '3D View' : <><Lock size={14} /> 3D View: {gateText(p)}</>}</button>
  </Panel>
}
export function Directory({ start = 'stations' }: { start?: 'stations' | 'lines' }) {
  const p = useStore(s => s.project)!, [q, setQ] = useState(''), [tab, setTab] = useState(start), [sort, setSort] = useState<'name' | 'lines' | 'status'>('name')
  const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase(), hit = (s: string) => fold(s).includes(fold(q))
  const rows = p.stations.map(s => ({ s, ls: D.linesAt(p, s.id) })).filter(r => hit(r.s.name) || r.ls.some(l => hit(D.lineLabel(l)))).sort((a, b) => (sort === 'lines' ? b.ls.length - a.ls.length : sort === 'status' ? (a.s.status ?? '~').localeCompare(b.s.status ?? '~') : 0) || a.s.name.localeCompare(b.s.name, 'vi'))
  const show = (s: Station) => { set({ selection: { type: 'station', id: s.id }, configuring: false, ...(get().panel === 'directory' ? { panel: 'none' as const } : {}) }); focusOn(s) }
  return <div className="directory"><div className="tabs">{(['stations', 'lines'] as const).map(t => <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>{t === 'stations' ? 'Stations' : 'Lines'}</button>)}</div>
    <input type="search" aria-label="Tìm" placeholder={tab === 'stations' ? 'Tìm ga hoặc tuyến' : 'Tìm tuyến'} value={q} onChange={e => setQ(e.target.value)} />
    {tab === 'stations' ? <><div className="sort">Xếp theo {(['name', 'lines', 'status'] as const).map(k => <button key={k} aria-pressed={sort === k} onClick={() => setSort(k)}>{{ name: 'tên', lines: 'số tuyến', status: 'trạng thái' }[k]}</button>)}</div>
      <ul className="list">{rows.map(({ s, ls }) => <li key={s.id}><button onClick={() => show(s)}><b>{s.name}</b><small>{s.status ? STATUS[s.status] : '—'}{p.walkEdges.some(e => e.a === s.id || e.b === s.id) && ', có đường đi bộ'}</small><span className="tags">{ls.map(l => <span key={l.id}><LineTag line={l} /> {D.floorLabel(D.floorOf(p, s.id, l.id))}</span>)}</span></button></li>)}</ul>{!rows.length && <p className="hint">{p.stations.length ? 'Không có ga phù hợp.' : 'Map chưa có ga.'}</p>}</>
      : <ul className="list">{p.lines.filter(l => hit(D.lineLabel(l))).map(l => { const c = D.components(p, l.id), st = p.stations.filter(s => c.some(x => x.includes(s.id))); return <li key={l.id} className="linerow"><LineTag line={l} />{c.length > 1 && <p className="bad">Đứt thành {c.length} phần. Reconnect stations.</p>}{!c.length && <p className="hint">Tuyến chưa có đoạn nào.</p>}<div className="stops">{st.map(s => <button key={s.id} onClick={() => show(s)}>{s.name}</button>)}</div></li> })}{!p.lines.length && <p className="hint">Map chưa có tuyến.</p>}</ul>}
  </div>
}
export const Diagnostics = () => { const p = useStore(s => s.project)!, b = useMemo(() => D.splitLines(p), [p.id, p.revision]); return b.length ? <button className="diag" onClick={() => { startTool('rail'); pickStation(b[0].components[0][0]) }}>{b[0].label} đứt thành {b[0].components.length} phần{b.length > 1 && `, cùng ${b.length - 1} tuyến khác`}. <u>Reconnect stations</u></button> : null }
