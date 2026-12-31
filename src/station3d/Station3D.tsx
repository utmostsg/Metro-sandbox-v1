import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, LocateFixed, Volume2, VolumeX } from 'lucide-react'
import { get, set, setSettings, useStore } from '../data/store'
import { colorName } from '../domain/colors'
import { floorLabel, floorOf, gates, lineLabel, linesAt, stationFloorList } from '../domain/project'
import { CONFIG } from '../data/config'
import { createScene, type Platform, type SceneHandle } from './scene'
import { StationSound } from './sound'
import type { Phase } from './fsm'
const SAY: Record<Phase, string> = { wait: 'Chờ tàu', approach: 'Tàu đang vào ga', open: 'Đang mở cửa', dwell: 'Cửa đang mở', close: 'Đang đóng cửa', depart: 'Tàu rời ga' }
export default function Station3D({ size }: { size: string; night: boolean }) {
  const p = useStore(s => s.project)!, id = useStore(s => s.station3d), { muted, volume } = useStore(s => s.settings)
  const st = p.stations.find(s => s.id === id) ?? p.stations[0], open = !!st && gates(p).g2, floors = st ? stationFloorList(p, st.id) : []
  const [pick, setPick] = useState<number | null>(null), floor = pick !== null && floors.includes(pick) ? pick : floors[0]
  const cv = useRef<HTMLCanvasElement>(null), scene = useRef<SceneHandle | null>(null), sound = useRef<StationSound | null>(null), vol = useRef(0); vol.current = muted ? 0 : volume
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading'), [tryNo, setTry] = useState(0), [now, setNow] = useState({ phase: 'wait' as Phase, service: -1 }), [fade, setFade] = useState(false)
  const platform = useMemo<Platform>(() => ({ name: st?.name ?? '', floor: floorLabel(floor ?? null), services: st ? linesAt(p, st.id).filter(l => floorOf(p, st.id, l.id) === floor).map(l => ({ label: lineLabel(l), short: l.identifierType === 'number' ? l.identifier : colorName(l.identifier).split(' #')[0], color: l.displayColor })) : [] }), [p.revision, st?.id, floor])
  useEffect(() => { if (!open) set({ view: 'map' }) }, [open])
  useEffect(() => {
    let live = true, key = ''; setState('loading')
    const wake = () => { try { sound.current ??= new StationSound(); if (!document.hidden) sound.current.resume(); sound.current.level(vol.current) } catch { /* audio unavailable: the view still works */ } }
    const hide = () => document.hidden ? sound.current?.suspend() : sound.current?.resume()
    createScene(cv.current!, (s, near) => { sound.current?.update(s.phase, s.speed, near); const k = s.phase + s.service; if (k !== key) { key = k; setNow({ phase: s.phase, service: s.service }) } }, () => live && setState('failed'))
      .then(h => { if (!live) return h.dispose(); scene.current = h; if (import.meta.env.DEV) Object.assign(window, { __s3d: h }); const c = cv.current!; h.resize(c.clientWidth, c.clientHeight); setState('ready') }).catch(e => { console.error(e); if (live) setState('failed') })
    wake(); addEventListener('pointerdown', wake); addEventListener('keydown', wake); document.addEventListener('visibilitychange', hide)
    return () => { live = false; removeEventListener('pointerdown', wake); removeEventListener('keydown', wake); document.removeEventListener('visibilitychange', hide); scene.current?.dispose(); scene.current = null; sound.current?.close(); sound.current = null }
  }, [tryNo])
  useEffect(() => { sound.current?.level(vol.current) }, [muted, volume])
  useEffect(() => { const c = cv.current; if (c) scene.current?.resize(c.clientWidth, c.clientHeight) }, [size, state])
  useEffect(() => { if (state !== 'ready') return; setFade(true); const t = setTimeout(() => { scene.current?.setPlatform(platform); setFade(false) }, 180); return () => clearTimeout(t) }, [platform, state])
  const svc = platform.services[now.service]
  return <div className="s3d"><canvas key={tryNo} ref={cv} aria-label={`Sân ga ${platform.name}, tầng ${platform.floor}`} /><div className="fade" style={{ opacity: fade || state === 'loading' ? 1 : 0 }} />
    <div className="bar"><button className="icon" aria-label="Rời sân ga" onClick={() => set({ view: 'map', selection: st ? { type: 'station', id: st.id } : null, configuring: false })}><ArrowLeft size={19} /></button>
      <select aria-label="Ga" value={st?.id} onChange={e => { setPick(null); set({ station3d: e.target.value }) }}>{p.stations.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
    <div className="lift" role="group" aria-label="Tầng">{floors.map(f => <button key={f} aria-pressed={f === floor} onClick={() => setPick(f)}>{floorLabel(f)}</button>)}</div>
    <div className="sound"><button className="icon" aria-label="Nhìn thẳng" title="Nhìn thẳng" onClick={() => scene.current?.reset()}><LocateFixed size={18} /></button><button className="icon" aria-label={muted ? 'Bật tiếng' : 'Tắt tiếng'} onClick={() => setSettings({ muted: !get().settings.muted })}>{muted ? <VolumeX size={18} /> : <Volume2 size={18} />}</button><input type="range" aria-label="Âm lượng" min={0} max={1} step={0.05} value={volume} onChange={e => setSettings({ volume: Number(e.target.value), muted: false })} /></div>
    <p className="now" aria-live="polite">{state === 'loading' ? 'Đang tải sân ga…' : !platform.services.length ? 'No service. Tầng này chưa có tuyến.' : <>{svc && <span className="linetag"><b style={{ background: svc.color }} />{svc.label}</span>} {SAY[now.phase]}{now.phase === 'open' && `, dừng ${CONFIG.TRAIN.open + CONFIG.TRAIN.dwell + CONFIG.TRAIN.close} giây`}</>}</p>
    {state === 'failed' && <div className="err" role="alert"><p>Không mở được sân ga 3D trên thiết bị này.</p><button className="primary" onClick={() => setTry(n => n + 1)}>Thử lại</button><button onClick={() => set({ view: 'map' })}>Về bản đồ</button></div>}
  </div>
}
