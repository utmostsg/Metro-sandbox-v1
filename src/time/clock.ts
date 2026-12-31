import { CONFIG } from '../data/config'
/** Real clock. ?now=<epoch ms> shifts it in dev builds only, for tests. */
const shift = (() => { try { const v = import.meta.env.DEV && new URLSearchParams(location.search).get('now'); return v ? Number(v) - Date.now() : 0 } catch { return 0 } })()
export const now = () => Date.now() + shift

export const visualPhase = (nowMs: number, anchorMs: number, offsetMs = 0) => {
  const c = CONFIG.VISUAL_CYCLE_MS; return ((((nowMs - anchorMs + offsetMs) % c) + c) % c) / c
}
/** Start so the visual hour equals the local hour at first launch. */
export function initialAnchor(nowMs: number) {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: CONFIG.TIME_ZONE, hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(nowMs)
  const g = (t: string) => Number(f.find(x => x.type === t)!.value) % (t === 'hour' ? 24 : 60)
  return nowMs - (g('hour') + g('minute') / 60) / 24 * CONFIG.VISUAL_CYCLE_MS
}
const KEYS: [number, string][] = [[0, '#12161D'], [5, '#344B65'], [8, '#B4D2E7'], [12, '#FFFFFF'], [16, '#F3E5BF'], [19, '#9F8051'], [22, '#202B38'], [24, '#12161D']]
type RGB = [number, number, number]
const parse = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) as RGB
export const mix = (a: RGB, b: RGB, t: number) => a.map((v, i) => v + (b[i] - v) * t) as RGB
export const css = (c: RGB) => `rgb(${c.map(v => Math.round(v)).join(',')})`
export function tintAt(hour: number): RGB {
  const h = Math.max(0, Math.min(24, hour)); let i = 1; while (h > KEYS[i][0]) i++
  const [h0, c0] = KEYS[i - 1], [h1, c1] = KEYS[i]; return mix(parse(c0), parse(c1), (h - h0) / (h1 - h0))
}
export function mapTheme(hour: number) {
  const land = tintAt(hour), lum = (land[0] * 0.299 + land[1] * 0.587 + land[2] * 0.114) / 255
  // Contrast colours cross over smoothly around mid luminance; text flips to the readable side.
  const k = Math.max(0, Math.min(1, (lum - 0.3) / 0.35)), s = k * k * (3 - 2 * k)
  const toward = (dark: number, light: number, d: RGB = [0, 0, 0]) => mix(mix(land, [255, 255, 255], light), mix(land, d, dark), s)
  return {
    hour, lum, night: lum < 0.45,
    land: css(land), water: css(toward(0.2, 0.17, [70, 90, 105])), green: css(toward(0.05, 0.04, [60, 90, 60])),
    building: css(toward(0.09, 0.08)), minor: css(toward(0.13, 0.13)), major: css(toward(0.28, 0.26)), border: css(toward(0.5, 0.45)),
    label: lum < 0.45 ? '#E9EDF0' : '#23282D', halo: css(land),
    seaOut: css(mix(land, [104, 148, 152], 0.5)), landOut: css(mix(land, [122, 142, 112], 0.52)),
  }
}
export type MapTheme = ReturnType<typeof mapTheme>
export const fmtTime = (ms: number) => new Intl.DateTimeFormat('vi-VN', { timeZone: CONFIG.TIME_ZONE, hour: '2-digit', minute: '2-digit', hour12: false }).format(ms)
export const fmtDate = (ms: number) => new Intl.DateTimeFormat('vi-VN', { timeZone: CONFIG.TIME_ZONE, day: '2-digit', month: '2-digit', year: 'numeric' }).format(ms)
export const fmtDur = (s: number) => { const m = Math.max(1, Math.round(s / 60)); return m < 60 ? `${m} phút` : `${Math.floor(m / 60)} giờ ${m % 60 ? m % 60 + ' phút' : ''}`.trim() }
export const fmtKm = (km: number) => km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1).replace('.', ',')} km`
export const fmtVnd = (v: number) => `${String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')} ₫`
