import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { Protocol } from 'pmtiles'
import type { Feature } from 'geojson'
import { CONFIG } from '../data/config'
import { cancelTool, get, pickStation, saveCamera, set, toast, useStore } from '../data/store'
import { inkOn } from '../domain/colors'
import { linesAt } from '../domain/project'
import type { MapTheme } from '../time/clock'
import { attachGestures } from '../ui/viewport'
import { lanes, offsetPath, pickEdges, type Pt } from './lanes'
import { applyTheme, buildStyle } from './style'
import { embedded } from '../data/embedded'
import { archive, archiveUrl, onArchive } from './archive'
import { inVietnam, validateStation } from './validate'

const inlineWorker = embedded('/worker.js')
maplibregl.setWorkerUrl(inlineWorker ? URL.createObjectURL(new Blob([inlineWorker], { type: 'text/javascript' })) : workerUrl)
const protocol = new Protocol(); protocol.add(archive()); maplibregl.addProtocol('pmtiles', protocol.tile)
let pickToken = 0
async function tapEmpty(lng: number, lat: number) {
  const { tool } = get(), token = ++pickToken, p = { lng, lat }
  if (tool === 'station') {
    set({ draftPoint: { ...p, state: 'checking' } })
    const v = await validateStation(p); if (token !== pickToken || get().tool !== 'station') return
    set({ draftPoint: v.ok ? { ...p, state: 'ok' } : { ...p, state: 'bad', message: v.message } })
  } else if (tool === 'from' || tool === 'to') {
    const ok = await inVietnam(p).catch(() => null); if (token !== pickToken || get().tool !== tool) return
    if (ok === null) toast('Chưa tải được ranh giới. Hãy thử lại.', 'warn')
    else if (!ok) toast('Hãy chọn điểm trong Việt Nam.', 'warn')
    else { set({ [tool]: p, plans: [], planIndex: 0 }); cancelTool() }
  }
}
export function MapView({ theme, size, hidden }: { theme: MapTheme; size: string; hidden: boolean }) {
  const el = useRef<HTMLDivElement>(null), ref = useRef<maplibregl.Map | null>(null)
  const [ready, setReady] = useState(false), [error, setError] = useState('')
  const project = useStore(s => s.project), selection = useStore(s => s.selection), pick = useStore(s => s.pick), draft = useStore(s => s.draftPoint)
  const from = useStore(s => s.from), to = useStore(s => s.to), plan = useStore(s => s.plans[s.planIndex]), focus = useStore(s => s.focus), tool = useStore(s => s.tool)

  useEffect(() => {
    let map: maplibregl.Map
    try { map = new maplibregl.Map({ container: el.current!, style: buildStyle(theme), interactive: false, attributionControl: false, bounds: CONFIG.VIETNAM_BOUNDS, fitBoundsOptions: { padding: 24 }, minZoom: 1.2, maxZoom: 19, fadeDuration: 150 }) }
    catch { setError('Trình duyệt này không mở được WebGL nên không vẽ được bản đồ.'); return }
    ref.current = map; if (import.meta.env.DEV) Object.assign(window, { __map: map })
    let live = true
    Promise.all([document.fonts.load('400 16px Overpass', 'Đ'), document.fonts.load('700 16px Overpass', 'Đ')]).finally(() => map.once('load', () => live && setReady(true)))
    if (map.loaded()) setReady(true)
    map.on('error', e => { if (/pmtiles|tiles|fetch|404/i.test(String(e.error?.message))) setError('Không tải được dữ liệu bản đồ Việt Nam. Xem README, mục Map data.') })
    map.on('moveend', () => { const s = get(); if (!s.project || !(map as unknown as { _userMoved?: boolean })._userMoved) return; const c = map.getCenter().wrap(); saveCamera({ lng: c.lng, lat: c.lat, zoom: map.getZoom() }) })
    const touch = () => { (map as unknown as { _userMoved: boolean })._userMoved = true }
    const edgesOnScreen = () => {
      const p = get().project!, pos = new Map(p.stations.map(s => [s.id, map.project([s.lng, s.lat])]))
      return lanes(p).map(l => { const a = pos.get(l.a)!, b = pos.get(l.b)!; return { id: l.id, pts: offsetPath([[a.x, a.y], [b.x, b.y]], l.offset) } })
    }
    const stationAt = (x: number, y: number) => {
      let best: string | null = null, d = 20
      for (const s of get().project?.stations ?? []) { const q = map.project([s.lng, s.lat]), e = Math.hypot(q.x - x, q.y - y); if (e < d) { d = e; best = s.id } }
      return best
    }
    const off = attachGestures(el.current!, {
      pan: (dx, dy) => { touch(); map.stop(); map.panBy([-dx, -dy], { duration: 0 }) },
      panEnd: (vx, vy) => { if (Math.hypot(vx, vy) > 0.25 && !matchMedia('(prefers-reduced-motion: reduce)').matches) map.panBy([-vx * 160, -vy * 160], { duration: 420, easing: t => 1 - (1 - t) ** 3 }) },
      zoom: (f, x, y) => { touch(); map.zoomTo(map.getZoom() + Math.log2(f), { around: map.unproject([x, y]), duration: 0 }) },
      tap: (x, y) => {
        const s = get(); if (!s.project) return
        const ll = map.unproject([x, y]).wrap(), st = stationAt(x, y)
        if (s.tool === 'rail' || s.tool === 'walk') return st ? pickStation(st) : toast('Hãy chạm vào một ga đã có.')
        if (s.tool === 'from' || s.tool === 'to' || s.tool === 'station') return void tapEmpty(ll.lng, ll.lat)
        if (st) return set({ selection: { type: 'station', id: st }, configuring: false, panel: 'none' })
        const e = pickEdges(x, y, edgesOnScreen())
        set({ configuring: false, ...(e.length ? { panel: 'none' as const } : {}), selection: !e.length ? null : e.length > 1 ? { type: 'choose', ids: e } : { type: s.project.railEdges.some(r => r.id === e[0]) ? 'rail' : 'walk', id: e[0] } })
      },
    })
    const swap = onArchive(a => { protocol.add(a); (map.getSource('vn') as maplibregl.VectorTileSource).setUrl(archiveUrl()) })
    return () => { live = false; swap(); setReady(false); off(); map.remove(); ref.current = null }
  }, [])

  useEffect(() => { if (ready && ref.current) applyTheme(ref.current, theme) }, [ready, theme])
  useEffect(() => { const t = setTimeout(() => !hidden && ref.current?.resize(), 60); return () => clearTimeout(t) }, [size, hidden])
  useEffect(() => {
    const m = ref.current; if (!m) return; (m as unknown as { _userMoved: boolean })._userMoved = false
    const c = project?.camera2D
    if (c) m.jumpTo({ center: [c.lng, c.lat], zoom: c.zoom }); else m.fitBounds(CONFIG.VIETNAM_BOUNDS, { padding: 24, duration: 0 })
  }, [project?.id])
  useEffect(() => { if (focus && ref.current) ref.current.easeTo({ center: [focus.lng, focus.lat], zoom: Math.max(ref.current.getZoom(), 12.5), duration: 600 }) }, [focus])

  useEffect(() => {
    const m = ref.current; if (!ready || !m) return
    const src = (id: string, features: Feature[]) => (m.getSource(id) as maplibregl.GeoJSONSource).setData({ type: 'FeatureCollection', features })
    if (!project) { src('net', []); src('stations', []); return }
    const pos = new Map(project.stations.map(s => [s.id, s])), line = new Map(project.lines.map(l => [l.id, l]))
    const route = new Set(plan?.revision === project.revision ? plan.legs.flatMap(l => l.kind === 'ride' ? l.hops.map(h => h.edgeId) : l.kind === 'walk' ? [l.edgeId] : []) : [])
    const sel = selection?.type === 'choose' ? selection.ids : selection ? [selection.id] : [], net: Feature[] = []
    for (const l of lanes(project)) {
      const a = pos.get(l.a)!, b = pos.get(l.b)!, ln = l.lineId ? line.get(l.lineId)! : null
      net.push({ type: 'Feature', properties: { type: l.type, color: ln?.displayColor ?? '#000000', offset: l.offset, hl: sel.includes(l.id) || route.has(l.id) }, geometry: { type: 'LineString', coordinates: [[a.lng, a.lat], [b.lng, b.lat]] } })
      if (ln?.identifierType === 'number') {
        const A = maplibregl.MercatorCoordinate.fromLngLat(a), B = maplibregl.MercatorCoordinate.fromLngLat(b), dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy) || 1
        const mid = new maplibregl.MercatorCoordinate((A.x + B.x) / 2 + dx * l.offset * 0.012, (A.y + B.y) / 2 + dy * l.offset * 0.012).toLngLat()
        net.push({ type: 'Feature', properties: { type: 'badge', text: ln.identifier, color: ln.displayColor, ink: inkOn(ln.displayColor), shift: [-dy / L * l.offset / 13, dx / L * l.offset / 13] }, geometry: { type: 'Point', coordinates: [mid.lng, mid.lat] } })
      }
    }
    src('net', net)
    src('stations', project.stations.map(s => ({ type: 'Feature', properties: { name: s.name, hub: linesAt(project, s.id).length > 1, on: sel.includes(s.id) || pick.a === s.id || pick.b === s.id }, geometry: { type: 'Point', coordinates: [s.lng, s.lat] } })))
  }, [ready, project?.revision, project?.id, project, selection, pick, plan])

  useEffect(() => {
    const m = ref.current; if (!ready || !m) return
    const f: Feature[] = [], pt = (p: { lng: number; lat: number }, color: string, text: string) => f.push({ type: 'Feature', properties: { color, text }, geometry: { type: 'Point', coordinates: [p.lng, p.lat] } })
    const ln = (a: { lng: number; lat: number }, b: { lng: number; lat: number }, color: string) => f.push({ type: 'Feature', properties: { color }, geometry: { type: 'LineString', coordinates: [[a.lng, a.lat], [b.lng, b.lat]] } })
    const A = project?.stations.find(s => s.id === pick.a), B = project?.stations.find(s => s.id === pick.b); if (A && B) ln(A, B, '#14171A')
    if (plan && plan.revision === project?.revision) { const q = plan.path; ln(q[0], q[1], '#14171A'); if (q.length > 2) ln(q[q.length - 2], q[q.length - 1], '#14171A') }
    if (from) pt(from, '#14171A', 'From'); if (to) pt(to, '#C8371E', 'To')
    if (draft) pt(draft, draft.state === 'bad' ? '#C8371E' : draft.state === 'ok' ? '#F2C230' : '#8A9299', '')
    ;(m.getSource('aux') as maplibregl.GeoJSONSource).setData({ type: 'FeatureCollection', features: f })
  }, [ready, from, to, plan, draft, pick, project?.revision])

  return <div className="layer" style={{ visibility: hidden ? 'hidden' : 'visible' }}>
    <div ref={el} className={`map ${tool !== 'idle' ? 'picking' : ''}`} role="application" aria-label="Bản đồ" />
    {error && <p className="map-error" role="alert">{error}</p>}
  </div>
}
