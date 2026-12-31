import { CONFIG } from '../data/config'
export type Phase = 'wait' | 'approach' | 'open' | 'dwell' | 'close' | 'depart'
const T = CONFIG.TRAIN, ORDER: Phase[] = ['wait', 'approach', 'open', 'dwell', 'close', 'depart']
export const CYCLE = ORDER.reduce((s, k) => s + T[k], 0)
const ease = (t: number) => t * t * (3 - 2 * t)
/** Pure function of elapsed seconds: position is -1 (arriving side) to 1 (gone), 0 at the marker. */
export function trainAt(elapsed: number, services: number) {
  const e = Math.max(0, elapsed), cycle = Math.floor(e / CYCLE); let t = e - cycle * CYCLE, i = 0
  while (i < ORDER.length - 1 && t >= T[ORDER[i]]) t -= T[ORDER[i++]]
  const phase = ORDER[i], u = Math.min(1, t / T[phase])
  return {
    phase, u, cycle, service: services ? cycle % services : -1, visible: services > 0 && phase !== 'wait',
    position: phase === 'approach' ? -((1 - u) ** 2) : phase === 'depart' ? u * u : phase === 'wait' ? -1 : 0,
    speed: phase === 'approach' ? 1 - u : phase === 'depart' ? u : 0,
    doors: phase === 'open' ? ease(u) : phase === 'dwell' ? 1 : phase === 'close' ? 1 - ease(u) : 0,
  }
}
