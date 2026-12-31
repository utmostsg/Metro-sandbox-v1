import { useEffect, useState } from 'react'
interface Box { rotated: boolean; vw: number; ox: number; oy: number; width: number; height: number }
let box: Box = { rotated: false, vw: 0, ox: 0, oy: 0, width: 0, height: 0 }
function measure(): Box {
  const v = window.visualViewport, w = v?.width ?? innerWidth, h = v?.height ?? innerHeight
  const typing = /INPUT|TEXTAREA/.test(document.activeElement?.tagName ?? '')
  // The on-screen keyboard shrinks the viewport; keep the orientation while typing.
  const rotated = typing && box.width ? box.rotated : innerHeight > innerWidth
  return { rotated, vw: w, ox: v?.offsetLeft ?? 0, oy: v?.offsetTop ?? 0, width: rotated ? h : w, height: rotated ? w : h }
}
/** Physical client coordinates to logical landscape coordinates. The single place that knows about rotation. */
export const toLogical = (e: { clientX: number; clientY: number }) => box.rotated ? { x: e.clientY - box.oy, y: box.vw - (e.clientX - box.ox) } : { x: e.clientX - box.ox, y: e.clientY - box.oy }
export function useViewport() {
  const [b, setB] = useState(() => (box = measure()))
  useEffect(() => {
    let raf = 0; const on = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => setB(box = measure())) }
    addEventListener('resize', on); visualViewport?.addEventListener('resize', on); visualViewport?.addEventListener('scroll', on); addEventListener('focusout', on)
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', on); visualViewport?.removeEventListener('resize', on); visualViewport?.removeEventListener('scroll', on); removeEventListener('focusout', on) }
  }, [])
  return b
}
export const shellStyle = (b: Box): React.CSSProperties => ({
  position: 'fixed', left: b.ox, top: b.oy, width: b.width, height: b.height, transformOrigin: '0 0',
  transform: b.rotated ? `translateX(${b.vw}px) rotate(90deg)` : undefined,
})
export interface Gestures { pan(dx: number, dy: number): void; panEnd?(vx: number, vy: number): void; zoom?(factor: number, x: number, y: number): void; tap?(x: number, y: number): void; hover?(x: number, y: number): void }
/** Pointer, pinch and wheel handling shared by map, schematic and 3D, so all agree in the rotated shell. */
export function attachGestures(el: HTMLElement | SVGElement, g: Gestures) {
  const pts = new Map<number, { x: number; y: number }>(); let moved = 0, multi = false, vx = 0, vy = 0, last = 0
  const centre = () => { const [a, b] = [...pts.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) } }
  const down = (e: PointerEvent) => { if (e.button) return; try { el.setPointerCapture(e.pointerId) } catch { /* synthetic pointer */ } pts.set(e.pointerId, toLogical(e)); if (pts.size === 1) { moved = 0; multi = false; vx = vy = 0 } else multi = true }
  const move = (e: PointerEvent) => {
    const p = toLogical(e), o = pts.get(e.pointerId); if (!o) return g.hover?.(p.x, p.y)
    if (pts.size === 1) {
      const dx = p.x - o.x, dy = p.y - o.y; moved += Math.hypot(dx, dy); pts.set(e.pointerId, p)
      if (moved > 6 && !multi) { const t = Math.max(1, e.timeStamp - last); vx = 0.6 * vx + 0.4 * dx / t; vy = 0.6 * vy + 0.4 * dy / t; g.pan(dx, dy) } last = e.timeStamp
    } else if (pts.size === 2) { const a = centre(); pts.set(e.pointerId, p); const b = centre(); g.pan(b.x - a.x, b.y - a.y); if (a.d > 0) g.zoom?.(b.d / a.d, b.x, b.y) }
  }
  const up = (e: PointerEvent) => {
    if (!pts.delete(e.pointerId) || pts.size) return
    if (e.type === 'pointerup' && !multi) { const p = toLogical(e); if (moved <= 6) g.tap?.(p.x, p.y); else if (e.timeStamp - last < 60) g.panEnd?.(vx, vy) }
  }
  const wheel = (e: WheelEvent) => { e.preventDefault(); const p = toLogical(e); g.zoom?.(Math.exp(-e.deltaY * (e.deltaMode ? 20 : 1) * (e.ctrlKey ? 0.01 : 0.0022)), p.x, p.y) }
  const list = [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up], ['wheel', wheel]] as [string, EventListener][]
  el.style.touchAction = 'none'; list.forEach(([n, f]) => el.addEventListener(n, f, { passive: false }))
  return () => list.forEach(([n, f]) => el.removeEventListener(n, f))
}
