import { useEffect, useState } from 'react'
import { get, set, setSettings, startTool, toast, useStore } from '../data/store'
import { floorLabel } from '../domain/project'
import { fmtDate, fmtDur, fmtKm, fmtTime, fmtVnd, now } from '../time/clock'
import { checkOrigin, issueTicket, planRoutes, planTimes, type Criterion, type RoutePlan, type Ticket } from '../trip/route'
import { inkOn } from '../domain/colors'
import { Directory } from './Panels'
import { X } from 'lucide-react'
const CRIT: Record<Criterion, string> = { fastest: 'Fastest', cheapest: 'Cheapest', transfers: 'Fewest transfers' }
export function Phone() {
  const [tab, setTab] = useState<'trip' | 'info'>('trip'), [t, setT] = useState(now())
  useEffect(() => { const i = setInterval(() => setT(now()), 10_000); return () => clearInterval(i) }, [])
  return <aside className="phone" aria-label="Điện thoại"><div className="screen"><div className="status"><b>{fmtTime(t)}</b><button className="icon" aria-label="Cất điện thoại" onClick={() => set({ panel: 'none', tool: 'idle' })}><X size={16} /></button></div>
    <div className="scroll">{tab === 'trip' ? <Trip t={t} /> : <Directory />}</div>
    <nav className="tabs"><button aria-pressed={tab === 'trip'} onClick={() => setTab('trip')}>🧭 Trip</button><button aria-pressed={tab === 'info'} onClick={() => setTab('info')}>🚇 Lookup</button></nav></div></aside>
}
const at = (p: { lng: number; lat: number }) => `${p.lat.toFixed(4)}, ${p.lng.toFixed(4)}`
function Trip({ t }: { t: number }) {
  const p = useStore(s => s.project)!, from = useStore(s => s.from), to = useStore(s => s.to), tool = useStore(s => s.tool), plans = useStore(s => s.plans), i = useStore(s => s.planIndex), [err, setErr] = useState('')
  useEffect(() => setErr(''), [from, to, p.revision])
  const stale = plans.length > 0 && plans[0].revision !== p.revision
  let central = ''; try { const c = checkOrigin(p, from); if (c) central = `Cách ${c.s.name} ${fmtKm(c.km)}` } catch (e) { central = (e as Error).message }
  const search = () => { try { set({ plans: planRoutes(p, from, to), planIndex: 0 }); setErr('') } catch (e) { set({ plans: [] }); setErr((e as Error).message) } }
  return <><div className="where">{([['from', 'From', from], ['to', 'To', to]] as const).map(([k, l, v]) => <button key={k} aria-pressed={tool === k} onClick={() => startTool(k)}><small>{l}</small>{tool === k ? 'Chạm điểm trên bản đồ…' : v ? at(v) : 'Chọn trên bản đồ'}</button>)}</div>
    <p className="hint">{central}</p>
    <div className="row"><button onClick={() => set({ from: null, to: null, plans: [], tool: 'idle' })}>Clear</button><button disabled={!from && !to} onClick={() => set({ from: to, to: from, plans: [] })}>Swap</button><button className="primary" disabled={!from || !to} onClick={search}>Search</button></div>
    {err && <p className="bad" role="alert">{err}</p>}{stale && <p className="bad">Mạng đã thay đổi. Hãy Search lại.</p>}
    {plans.map((r, k) => { const tm = planTimes(r, t); return <button key={k} className="plan" aria-pressed={k === i} onClick={() => set({ planIndex: k })}><small>{plans.length > 1 ? r.criteria.map(c => CRIT[c]).join(', ') : 'Route'}</small><strong>{fmtTime(tm.depart)} → {fmtTime(tm.arrive)}</strong><span>{fmtDur(r.seconds)}, {fmtVnd(r.costVnd)}, {fmtKm(r.km)}, {r.transfers} lần chuyển</span></button> })}
    {plans[i] && <Itinerary r={plans[i]} />}{plans[i] && !stale && <Export r={plans[i]} />}</>
}
function Itinerary({ r }: { r: RoutePlan }) {
  return <ol className="itin">{r.legs.map((l, i) => <li key={i} className={l.kind}>{l.kind === 'ride' ? <><i style={{ background: l.color }} /><b style={{ background: l.color, color: inkOn(l.color) }} className="chip">{l.label}</b><p className="strong">{l.from} → {l.to}</p><small>Tầng {floorLabel(l.fromFloor)} → {floorLabel(l.toFloor)}, {l.hops.length} ga, {fmtKm(l.km)}, {fmtDur(l.seconds)}</small><strong>{fmtVnd(l.costVnd)}</strong>{l.hops.length > 1 && <small>Qua {l.hops.slice(0, -1).map(h => h.to).join(', ')}</small>}</>
    : l.kind === 'transfer' ? <><i /><p>Đổi tuyến tại {l.from}</p><small>{fmtDur(l.seconds)}</small></> : <><i /><p>🚶 {l.from} → {l.to}</p><small>{fmtKm(l.km)}, {fmtDur(l.seconds)}</small></>}</li>)}
    {!r.hops && <li><p className="strong">No metro ride needed</p></li>}<li><small>Thời gian là ước tính, theo đường chim bay.</small></li></ol>
}
function Export({ r }: { r: RoutePlan }) {
  const name = useStore(s => s.settings.playerName), [busy, setBusy] = useState(false), [out, setOut] = useState<{ t: Ticket; url: string; file: string } | null>(null)
  useEffect(() => setOut(null), [r]); useEffect(() => () => { if (out) URL.revokeObjectURL(out.url) }, [out])
  const go = async () => {
    try { setBusy(true); const t = issueTicket(get().project!, r, name, now()), { ticketPdf } = await import('../trip/pdf'), { blob, file } = await ticketPdf(t); setOut({ t, url: URL.createObjectURL(blob), file }) }
    catch (e) { toast((e as Error).message, 'warn') } finally { setBusy(false) }
  }
  return <form className="export" onSubmit={e => { e.preventDefault(); void go() }}><label>Player<input value={name} maxLength={60} onChange={e => setSettings({ playerName: e.target.value })} autoComplete="off" /></label><button className="primary wide" disabled={busy || !name.trim()}>{busy ? 'Đang lập vé…' : 'Export Ticket'}</button>
    {out && <div className="issued"><b>{out.t.id}</b><p>{fmtTime(out.t.departAt)} {fmtDate(out.t.departAt)} → {fmtTime(out.t.arriveAt)} {fmtDate(out.t.arriveAt)}</p><a href={out.url} download={out.file}>Tải vé PDF</a></div>}</form>
}
