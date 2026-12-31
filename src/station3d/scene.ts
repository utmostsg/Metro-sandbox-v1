import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { CONFIG } from '../data/config'
import { assetBytes } from '../data/embedded'
import { inkOn } from '../domain/colors'
import { attachGestures } from '../ui/viewport'
import { trainAt } from './fsm'

export interface Service { label: string; short: string; color: string }
export interface Platform { name: string; floor: string; services: Service[] }
const BAYS = 15, CARS = 5, PITCH = 5, CAR = 15, FAR = 92
let assets: Promise<[THREE.Group, THREE.Group]> | null = null
const load = () => assets ??= Promise.all(['/3d/station.glb', '/3d/train.glb'].map(u => assetBytes(u).then(b => new GLTFLoader().parseAsync(b, '')).then(g => g.scene))).catch(e => { assets = null; throw e }) as Promise<[THREE.Group, THREE.Group]>
const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const }

/** Repeats one GLB object along X with a single draw call per material. */
function repeat(root: THREE.Object3D, name: string, xs: number[], swap: Record<string, THREE.Material> = {}) {
  const src = root.getObjectByName(name); if (!src) throw new Error(`Thiếu ${name} trong mô hình.`)
  src.updateWorldMatrix(true, true); const group = new THREE.Group()
  src.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return
    const base = m.material as THREE.Material, im = new THREE.InstancedMesh(m.geometry, swap[base.name] ?? base, xs.length); im.frustumCulled = false; im.userData.rest = m.matrixWorld.clone()
    if (base.name === 'GLASS') im.renderOrder = 2; group.add(im) })
  const place = (dx: number) => group.children.forEach(c => { const im = c as THREE.InstancedMesh; xs.forEach((x, i) => im.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x + dx, 0, 0).multiply(im.userData.rest))); im.instanceMatrix.needsUpdate = true })
  place(0); return { group, place }
}
function drawSign(ctx: CanvasRenderingContext2D, w: number, h: number, p: Platform, big: boolean) {
  ctx.fillStyle = '#F7F7F4'; ctx.fillRect(0, 0, w, h); const pad = h * 0.2; let right = w - pad
  ctx.textBaseline = 'alphabetic'; const base = h * 0.68
  ctx.fillStyle = '#14171A'; ctx.font = `700 ${h * 0.46}px Overpass`; const fw = ctx.measureText(p.floor).width + h * 0.3; ctx.fillRect(right - fw, h * 0.18, fw, h * 0.58); ctx.fillStyle = '#F7F7F4'; ctx.fillText(p.floor, right - fw + h * 0.15, base - h * 0.03); right -= fw + pad * 0.7
  if (big) for (const s of [...p.services].reverse().slice(0, 6)) { ctx.font = `700 ${h * 0.36}px Overpass`; const t = s.short, sw = Math.max(h * 0.5, ctx.measureText(t).width + h * 0.24); if (right - sw < w * 0.45) break; ctx.fillStyle = s.color; ctx.fillRect(right - sw, h * 0.2, sw, h * 0.54); ctx.fillStyle = inkOn(s.color); ctx.textAlign = 'center'; ctx.fillText(t, right - sw / 2, base - h * 0.06); ctx.textAlign = 'left'; right -= sw + pad * 0.4 }
  let size = h * 0.5; ctx.font = `700 ${size}px Overpass`; const room = right - pad * 2, tw = ctx.measureText(p.name).width; if (tw > room) size = Math.max(h * 0.26, size * room / tw); ctx.font = `700 ${size}px Overpass`
  let name = p.name; while (name.length > 4 && ctx.measureText(name).width > room) name = name.replace(/.…?$/u, '…'); ctx.fillStyle = '#14171A'; ctx.fillText(name, pad, base - (h * 0.5 - size) * 0.3)
  const n = Math.max(1, p.services.length); for (let i = 0; i < n; i++) { ctx.fillStyle = p.services[i]?.color ?? '#8A9299'; ctx.fillRect(w / n * i, h * 0.88, w / n + 1, h * 0.12) }
}
/** Fictional posters: a night market, a tea stall and a kite festival. */
function posters() {
  const [c, x] = canvas(1536, 256), W = 512
  const type = (i: number, a: string, b: string, col: string) => { x.fillStyle = col; x.font = '700 50px Overpass'; x.fillText(a, i * W + 24, 74); x.font = '400 27px Overpass'; x.fillText(b, i * W + 26, 112) }
  x.fillStyle = '#23365C'; x.fillRect(0, 0, W, 256); x.fillStyle = '#F2C230'; for (let i = 0; i < 9; i++) { x.beginPath(); x.ellipse(36 + i * 56, 176 + Math.sin(i * 1.3) * 16, 15, 20, 0, 0, 7); x.fill() } x.fillStyle = '#D7563D'; x.fillRect(0, 214, W, 42)
  x.fillStyle = '#E9E2CF'; x.fillRect(W, 0, W, 256); x.fillStyle = '#4E7F56'; x.beginPath(); x.ellipse(W + 408, 170, 82, 26, 0, 0, 7); x.fill(); x.fillStyle = '#B5682E'; x.beginPath(); x.moveTo(W + 336, 122); x.lineTo(W + 480, 122); x.lineTo(W + 456, 214); x.lineTo(W + 360, 214); x.fill()
  x.fillStyle = '#8CC6DE'; x.fillRect(2 * W, 0, W, 256); x.fillStyle = '#5FA05A'; x.beginPath(); x.ellipse(2 * W + 256, 300, 380, 96, 0, 0, 7); x.fill(); x.fillStyle = '#C8371E'; x.beginPath(); x.moveTo(2 * W + 420, 30); x.lineTo(2 * W + 474, 88); x.lineTo(2 * W + 420, 172); x.lineTo(2 * W + 366, 88); x.fill()
  type(0, 'Chợ đêm Đèn Lồng', 'Mở đến nửa đêm', '#FFFFFF'); type(1, 'Trà Sen Hiên', 'Pha chậm, uống thong thả', '#2C2A22'); type(2, 'Hội diều đồng', 'Cuối tuần này', '#14171A')
  const full = new THREE.CanvasTexture(c); full.colorSpace = THREE.SRGBColorSpace; full.flipY = false; return full
}
export interface SceneHandle { setPlatform(p: Platform): void; resize(w: number, h: number): void; reset(): void; dispose(): void; skip(s: number): void; stats(): object }
export async function createScene(el: HTMLCanvasElement, onTick: (s: ReturnType<typeof trainAt>, near: number) => void, onLost: () => void): Promise<SceneHandle> {
  const [station, train] = await load(); await document.fonts.load('700 64px Overpass', 'Đ')
  const renderer = new THREE.WebGLRenderer({ canvas: el, antialias: true, powerPreference: 'high-performance' }), mobile = matchMedia('(pointer:coarse)').matches
  let ratio = Math.min(devicePixelRatio, mobile ? 1.5 : 2); renderer.setPixelRatio(ratio); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#1B2025'); scene.fog = new THREE.Fog('#2B3238', 26, 95)
  scene.add(new THREE.HemisphereLight('#FFFDF6', '#B9BDBB', 2.1)); const key = new THREE.DirectionalLight('#FFF4DF', 1.5); key.position.set(3, 9, 5); scene.add(key); const side = new THREE.DirectionalLight('#DCE9F2', 0.5); side.position.set(-8, 3, -2); scene.add(side)
  const camera = new THREE.PerspectiveCamera(CONFIG.CAMERA.fov, 1, 0.1, 160); camera.position.set(0, CONFIG.CAMERA.eye, CONFIG.CAMERA.back); camera.rotation.order = 'YXZ'

  const own: { dispose(): void }[] = [], tex = (w: number, h: number) => { const [c, ctx] = canvas(w, h), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); t.flipY = false; own.push(t); return { ctx, t, w, h } }
  const front = tex(2048, 238), wall = tex(1536, 226), flank = tex(1280, 190), ads = posters(); own.push(ads)
  const flat = (map: THREE.Texture) => { const m = new THREE.MeshBasicMaterial({ map, color: '#E4E4E0', toneMapped: false }); own.push(m); return m }
  const adMat = [0, 1, 2].map(i => { const t = ads.clone(); t.repeat.set(1 / 3, 1); t.offset.set(i / 3, 0); own.push(t); return flat(t) })
  const bays = Array.from({ length: BAYS }, (_, i) => (i - (BAYS - 1) / 2) * PITCH), cars = Array.from({ length: CARS }, (_, i) => (i - (CARS - 1) / 2) * CAR), sides = [-12.5, -7.5, 7.5, 12.5]
  for (const n of ['STATION_BAY']) scene.add(repeat(station, n, bays).group)
  scene.add(repeat(station, 'SIGN_FRONT', bays, { SIGN: flat(front.t) }).group, repeat(station, 'SIGN_WALL', bays, { SIGN: flat(wall.t) }).group, repeat(station, 'SIGN_SIDE_FRAME', sides).group, repeat(station, 'SIGN_SIDE', sides, { SIGN: flat(flank.t) }).group)
  adMat.forEach((m, k) => scene.add(repeat(station, 'AD_WALL', bays.filter((_, i) => i % 3 === k).map(x => x + 2.5), { AD: m }).group))
  const end = repeat(station, 'STATION_END', [37.5]).group, end2 = end.clone(); end2.rotation.y = 0; end2.scale.x = -1; scene.add(end, end2)
  const psd = [repeat(station, 'PSD_LEFT', bays), repeat(station, 'PSD_RIGHT', bays)]; psd.forEach(p => scene.add(p.group))

  let paint!: THREE.MeshStandardMaterial; train.traverse(o => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial; if (m?.name === 'TRAIN_LINE_COLOR' && !paint) paint = m.clone() }); own.push(paint)
  const swap = { TRAIN_LINE_COLOR: paint }, rig = new THREE.Group(), doors = [repeat(train, 'TRAIN_DOOR_LEFT', bays, swap), repeat(train, 'TRAIN_DOOR_RIGHT', bays, swap)], nose = repeat(train, 'TRAIN_NOSE', [30], swap).group, tail = nose.clone(); tail.scale.x = -1
  // Mirrored groups need the opposite winding; the shared materials are double sided only there.
  for (const g of [tail, end2]) g.traverse(o => { const m = o as THREE.InstancedMesh; if (m.isMesh) { const k = (m.material as THREE.Material).clone(); k.side = THREE.DoubleSide; own.push(k); m.material = k; if (k.name === 'TRAIN_LINE_COLOR') tail.userData.paint = k } })
  rig.add(repeat(train, 'TRAIN_CAR', cars, swap).group, ...doors.map(d => d.group), nose, tail); adMat.forEach((m, k) => rig.add(repeat(train, 'AD_TRAIN', cars.filter((_, i) => i % 3 === k), { AD: m }).group)); scene.add(rig); rig.visible = false

  let plat: Platform = { name: '', floor: '', services: [] }, yaw = 0, pitch = 0, elapsed = 0, prev = 0, raf = 0, lastDoor = -1, service = -2, slow = 0, frames = 0, fps = 0, mark = 0, alive = true
  const lim = CONFIG.CAMERA, clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v)), look = () => camera.rotation.set(pitch * Math.PI / 180, yaw * Math.PI / 180, 0)
  const frame = (t: number) => {
    raf = requestAnimationFrame(frame); const dt = prev ? Math.min(0.1, (t - prev) / 1000) : 0; prev = t; elapsed += dt
    const s = trainAt(elapsed, plat.services.length), dir = s.cycle % 2 ? -1 : 1; rig.visible = s.visible; rig.position.x = s.position * FAR * dir
    if (s.service !== service) { service = s.service; const c = plat.services[service]?.color; if (c) { paint.color.set(c); (tail.userData.paint as THREE.MeshStandardMaterial | undefined)?.color.set(c) } }
    if (s.doors !== lastDoor) { lastDoor = s.doors; psd[0].place(-0.98 * s.doors); psd[1].place(0.98 * s.doors); doors[0].place(-0.73 * s.doors); doors[1].place(0.73 * s.doors) }
    renderer.render(scene, camera); onTick(s, s.visible ? 1 - Math.min(1, Math.abs(s.position)) : 0)
    frames++; if (t - mark > 1000) { fps = Math.round(frames * 1000 / (t - mark)); frames = 0; mark = t; slow = fps < 28 ? slow + 1 : 0; if (slow >= 4 && ratio > 0.8) { ratio = Math.max(0.75, ratio * 0.75); renderer.setPixelRatio(ratio); slow = 0 } }
  }
  const run = (on: boolean) => { cancelAnimationFrame(raf); prev = 0; if (on && alive) raf = requestAnimationFrame(frame) }
  const vis = () => run(!document.hidden); document.addEventListener('visibilitychange', vis)
  const off = attachGestures(el, { pan: (dx, dy) => { yaw = clamp(yaw + dx * 0.16, lim.yawDeg); pitch = clamp(pitch + dy * 0.1, lim.pitchDeg); look() } })
  const key2 = (e: KeyboardEvent) => { if (/SELECT|INPUT/.test((e.target as HTMLElement).tagName)) return; const k = { ArrowLeft: [6, 0], ArrowRight: [-6, 0], ArrowUp: [0, 4], ArrowDown: [0, -4] }[e.key]; if (k) { yaw = clamp(yaw + k[0], lim.yawDeg); pitch = clamp(pitch + k[1], lim.pitchDeg); look() } }; addEventListener('keydown', key2)
  const lost = (e: Event) => { e.preventDefault(); run(false); if (alive) onLost() }; el.addEventListener('webglcontextlost', lost); vis()
  return {
    setPlatform(p) { plat = p; elapsed = 0; service = -2; for (const [k, big] of [[front, true], [wall, false], [flank, true]] as const) { drawSign(k.ctx, k.w, k.h, p, big); k.t.needsUpdate = true } },
    resize(w, h) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix() }, reset() { yaw = pitch = 0; look() }, skip(s) { elapsed += s },
    stats: () => ({ fps, yaw, pitch, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, elapsed }),
    dispose() { alive = false; run(false); off(); document.removeEventListener('visibilitychange', vis); removeEventListener('keydown', key2); el.removeEventListener('webglcontextlost', lost); scene.traverse(o => { if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose() }); own.forEach(o => o.dispose()); renderer.dispose() },
  }
}
