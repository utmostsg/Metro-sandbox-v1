/** Ordered so that early picks are far apart; none is close to the black walking dash or to white. */
export const PALETTE: [string, string][] = [
  ['#D7263D', 'Red'], ['#1B6FD1', 'Blue'], ['#1E9E57', 'Green'], ['#F28C1B', 'Orange'], ['#8B3FC4', 'Purple'],
  ['#12A8B8', 'Teal'], ['#E0489B', 'Pink'], ['#A0662A', 'Brown'], ['#E3B505', 'Yellow'], ['#7DB51F', 'Lime'],
  ['#5B6EE1', 'Indigo'], ['#F26B5E', 'Coral'], ['#0E7C6B', 'Pine'], ['#B0125B', 'Magenta'], ['#4FB5EE', 'Sky blue'],
  ['#8C8420', 'Olive'], ['#C98BE0', 'Lilac'], ['#9C3B1F', 'Rust'], ['#3FC98E', 'Mint'],
]
export const normalizeHex = (v: string): string | null => {
  const m = v.trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i)
  if (!m) return null
  const h = m[1].length === 3 ? [...m[1]].map(c => c + c).join('') : m[1]
  return '#' + h.toUpperCase()
}
export const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]
export const colorName = (hex: string) => {
  const [r, g, b] = rgb(hex); let best = '', d = Infinity
  for (const [h, n] of PALETTE) { const [x, y, z] = rgb(h); const e = (r - x) ** 2 + (g - y) ** 2 + (b - z) ** 2; if (e < d) { d = e; best = n } }
  return d === 0 ? best : `${best} ${hex}`
}
export const inkOn = (hex: string) => { const [r, g, b] = rgb(hex); return r * 0.299 + g * 0.587 + b * 0.114 > 150 ? '#14171A' : '#FFFFFF' }
const hsl = (h: number, s: number, l: number) => {
  const f = (n: number) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))) }
  return '#' + [f(0), f(8), f(4)].map(x => x.toString(16).padStart(2, '0')).join('').toUpperCase()
}
/** Random unused colour. Palette first, then generated hues with controlled lightness. */
export function allocateColor(used: Iterable<string>, rng: () => number = Math.random): string {
  const taken = new Set(used)
  const free = PALETTE.map(p => p[0]).filter(c => !taken.has(c))
  if (free.length) return free[Math.min(free.length - 1, Math.floor(rng() * free.length))]
  for (let i = taken.size; ; i++) {
    const c = hsl((i * 137.508) % 360, 0.55 + 0.1 * (i % 3), 0.38 + 0.07 * (i % 4))
    if (!taken.has(c)) return c
  }
}
