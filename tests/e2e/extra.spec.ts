import fs from 'node:fs'
import { test } from '@playwright/test'
import { at, boot, expect, jump, seed, state } from './helpers'
/* eslint-disable @typescript-eslint/no-explicit-any */
test('colour map, storage failure and backup (G03 P02)', async ({ page }) => {
  await boot(page); await page.evaluate(() => { const { S, D } = (window as any).__dev; let p = D.createProject('Màu'); for (const [n, x, y] of [['Central', 106.6985, 10.7713], ['B', 106.7065, 10.7835]]) p = D.addStation(p, n, x, y).project; S.openProject(p) }); await jump(page, 106.7, 10.778, 14)
  await page.getByRole('button', { name: 'New Connection' }).click(); await page.getByRole('button', { name: 'Color', exact: true }).click(); await page.getByRole('button', { name: 'Green', exact: true }).click()
  for (const q of [[106.6985, 10.7713], [106.7065, 10.7835]]) { const [x, y] = await at(page, q[0], q[1]); await page.mouse.click(x, y) } await page.getByRole('button', { name: 'Connect', exact: true }).click()
  expect((await state(page)).project.lines[0]).toMatchObject({ identifierType: 'color', identifier: '#1E9E57', displayColor: '#1E9E57' }); await page.waitForTimeout(600)
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError') }; const { S, D } = (window as any).__dev; S.mutate((p: any) => D.addWalk(p, p.stations[0].id, p.stations[1].id).project) })
  await expect(page.locator('.title small')).toContainText('Chưa lưu'); await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'Về danh sách map' }).click(); await expect(page.locator('.toast')).toContainText('sao lưu')
  const dl = page.waitForEvent('download'); await page.getByRole('button', { name: 'Tải bản sao lưu' }).click(); expect((await dl).suggestedFilename()).toBe('Màu.metro.json')
})
test('long ticket paginates; schematic picks', async ({ page }) => {
  await boot(page); await seed(page); await page.getByRole('button', { name: 'Schematic' }).click(); await page.waitForTimeout(200); await page.screenshot({ path: '.shots/schematic.png' })
  const r = await page.evaluate(async () => { const { D, R, P } = (window as any).__dev; let p = D.createProject('Tuyến rất dài xuyên Việt'); const ids: string[] = []; for (let i = 0; i < 45; i++) { const s = D.addStation(p, i ? `Ga Nguyễn Thị Minh Khai số ${i}` : 'Hà Nội Central', 105.8, 21 - i * 0.05); p = s.project; ids.push(s.id) } for (let i = 1; i < 45; i++) p = D.addRail(p, 'number', String(1 + (i >> 4)), ids[i - 1], ids[i]).project
    const plan = R.planRoutes(p, p.stations[0], p.stations[44])[0], o = await P.ticketPdf(R.issueTicket(p, plan, 'Trẫm', Date.now())), u = new Uint8Array(await o.blob.arrayBuffer()); let s = ''; u.forEach(b => s += String.fromCharCode(b)); return { pages: o.pages, cost: plan.costVnd, b: btoa(s) } })
  fs.writeFileSync('.shots/long.pdf', Buffer.from(r.b, 'base64')); expect(r.pages).toBeGreaterThan(1); expect(r.cost).toBe(44 * 8000)
  if (process.env.WRITE_DEMO) fs.writeFileSync('tests/fixtures/saigon-demo.metro.json', JSON.stringify((await state(page)).project, null, 1))
})
