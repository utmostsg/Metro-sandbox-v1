import { expect, type Page } from '@playwright/test'
/* eslint-disable @typescript-eslint/no-explicit-any */
export async function boot(page: Page, query = '') { const errors: string[] = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => m.type() === 'error' && errors.push(m.text())); await page.goto('/' + query); await page.waitForFunction(() => (window as any).__dev && (window as any).__map?.loaded()); return errors }
export const seed = (page: Page, configure = true) => page.evaluate(cfg => {
  const { S, D } = (window as any).__dev; let p = D.createProject('Sài Gòn mẫu'); const I: Record<string, string> = {}
  for (const [k, n, x, y] of [['c', 'Saigon Central', 106.6985, 10.7713], ['b', 'Ba Son', 106.7065, 10.7835], ['v', 'Văn Thánh', 106.7155, 10.7962], ['t', 'Thảo Điền', 106.7335, 10.8007], ['q', 'Chợ Lớn', 106.6601, 10.752], ['p', 'Phú Nhuận', 106.678, 10.799], ['h', 'Thủ Thiêm', 106.72, 10.772]] as const) { const r = D.addStation(p, n, x, y); p = r.project; I[k] = r.id }
  for (const [l, a, b] of [['1', 'c', 'b'], ['1', 'b', 'v'], ['1', 'v', 't'], ['2', 'c', 'b'], ['2', 'b', 'h'], ['3', 'q', 'c'], ['3', 'c', 'p']]) p = D.addRail(p, 'number', l, I[a], I[b]).project
  p = D.addWalk(p, I.p, I.v).project; p = D.addWalk(p, I.c, I.b).project
  if (cfg) for (const s of p.stations) { const u = ['Saigon Central', 'Ba Son'].includes(s.name); p = D.setStatus(p, s.id, u ? 'underground' : 'sky') }
  if (cfg) for (const s of p.stations) { const u = ['Saigon Central', 'Ba Son'].includes(s.name); D.linesAt(p, s.id).forEach((l: any, i: number) => { p = D.setFloor(p, s.id, l.id, u ? -(i + 1) : i + 1) }) }
  S.openProject(p); return I
}, configure)
export const at = async (page: Page, lng: number, lat: number) => page.evaluate(([x, y]) => { const q = (window as any).__map.project([x, y]); return [q.x, q.y] }, [lng, lat])
export const idle = (page: Page) => page.waitForFunction(() => (window as any).__map.loaded() && !(window as any).__map.isMoving())
export const state = (page: Page) => page.evaluate(() => { const s = (window as any).__dev.S.get(); return JSON.parse(JSON.stringify({ project: s.project, selection: s.selection, save: s.save, from: s.from, to: s.to, view: s.view, plans: s.plans })) })
export const jump = async (page: Page, lng: number, lat: number, zoom: number) => { await page.evaluate(([x, y, z]) => (window as any).__map.jumpTo({ center: [x, y], zoom: z }), [lng, lat, zoom]); await idle(page) }
export { expect }
