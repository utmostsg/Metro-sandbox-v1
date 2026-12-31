import fs from 'node:fs'
import { test } from '@playwright/test'
import { at, boot, expect, idle, jump, seed, state } from './helpers'
const shots = '.shots'; fs.mkdirSync(shots, { recursive: true })

test('editor: place, reject, connect, path, delete, reload (P01 M01 G01 G02 G04 G05 G06)', async ({ page }) => {
  const errors = await boot(page)
  await page.getByLabel('Tên map mới').fill('Map thử'); await page.getByRole('button', { name: 'New Map' }).click(); await jump(page, 106.7, 10.778, 14)
  const place = async (name: string, lng: number, lat: number) => { const [x, y] = await at(page, lng, lat); await page.mouse.click(x, y); await page.getByLabel('Tên ga').fill(name); await page.getByRole('button', { name: 'Place' }).click() }
  await page.getByRole('button', { name: 'New Station' }).click()
  const [wx, wy] = await at(page, 106.7095, 10.779); await page.mouse.click(wx, wy); await expect(page.getByRole('alert')).toContainText('mặt nước')
  await place('Saigon Central', 106.6985, 10.7713); await place('Ba Son', 106.7065, 10.7835); await place('Tân Định', 106.690, 10.789)
  await page.mouse.move(500, 400); await page.mouse.down(); await page.mouse.move(420, 380, { steps: 5 }); await page.mouse.up(); await idle(page); expect((await state(page)).project.stations).toHaveLength(3)
  await page.getByRole('button', { name: 'New Connection' }).click()
  const connect = async (n: string, a: [number, number], b: [number, number]) => { await page.getByLabel('Số tuyến').fill(n); for (const q of [a, b]) { const [x, y] = await at(page, ...q); await page.mouse.click(x, y) } await page.getByRole('button', { name: 'Connect', exact: true }).click() }
  const A: [number, number] = [106.6985, 10.7713], B: [number, number] = [106.7065, 10.7835], C: [number, number] = [106.690, 10.789]
  await connect('1', A, B); await connect('2', A, B); await connect('01', B, C); let s = await state(page)
  expect(s.project.railEdges).toHaveLength(3); expect(s.project.lines).toHaveLength(2); await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Add Path' }).click(); for (const q of [A, C]) { const [x, y] = await at(page, ...q); await page.mouse.click(x, y) } await page.locator('.panel').getByRole('button', { name: 'Add Path' }).click(); await page.keyboard.press('Escape')
  await page.waitForTimeout(700); const before = (await state(page)).project; expect(before.walkEdges).toHaveLength(1)
  await page.reload(); await page.waitForFunction(() => (window as never as { __dev: unknown }).__dev); await page.getByRole('button', { name: /Map thử/ }).first().click(); s = await state(page)
  expect(s.project.lines).toEqual(before.lines); expect(s.project.railEdges).toEqual(before.railEdges)
  await page.getByRole('button', { name: 'Schematic' }).click(); const id = before.railEdges[0].id
  const mid = await page.locator(`path[data-edge="${id}"]`).evaluate((e: SVGPathElement) => { const p = e.getPointAtLength(e.getTotalLength() * 0.3), m = e.getScreenCTM()!; const q = new DOMPoint(p.x, p.y).matrixTransform(m); return [q.x, q.y] })
  await page.mouse.click(mid[0], mid[1]); if (await page.getByText('Chọn đoạn').count()) await page.locator('.panel .list button').first().click()
  expect((await state(page)).selection.id).toBe(id); await page.locator('.panel').getByRole('button', { name: 'Delete' }).click()
  s = await state(page); expect(s.project.railEdges.map((e: { id: string }) => e.id)).toEqual(before.railEdges.slice(1).map((e: { id: string }) => e.id)); await expect(page.locator('.toast')).toContainText('đứt thành 2 phần'); await page.screenshot({ path: `${shots}/schematic-split.png` })
  expect(errors).toEqual([])
})
test('gates open in order, then trip and ticket (U01 T02 T05)', async ({ page }) => {
  const errors = await boot(page); await seed(page, false); await jump(page, 106.70, 10.777, 13)
  await page.getByRole('button', { name: '3D View' }).click({ force: true }); await expect(page.getByRole('status')).toContainText('7 ga'); expect((await state(page)).view).toBe('map')
  const [x, y] = await at(page, 106.6985, 10.7713); await page.mouse.click(x, y); await page.getByRole('button', { name: 'View', exact: true }).click(); await page.getByRole('button', { name: 'Underground' }).click()
  await expect(page.locator('.panel select').first()).toBeDisabled(); await expect(page.locator('.panel .wide')).toBeDisabled(); await page.screenshot({ path: `${shots}/configure.png` }); await page.keyboard.press('Escape'); await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Phone' }).click(); const tap = async (k: RegExp, lng: number, lat: number) => { await page.getByRole('button', { name: k }).click(); const [a, b] = await at(page, lng, lat); await page.mouse.click(a, b) }
  await tap(/^From/, 106.664, 10.760); await tap(/^To/, 106.724, 10.776); await page.getByRole('button', { name: 'Search' }).click()
  await expect(page.locator('.plan').first()).toBeVisible(); await page.getByLabel('Player').fill('Nguyễn Thị Hữu Đức'); await page.getByRole('button', { name: 'Export Ticket' }).click()
  const dl = page.waitForEvent('download'); await page.getByRole('link', { name: 'Tải vé PDF' }).click(); const f = await dl; await f.saveAs(`${shots}/ticket.pdf`); expect(fs.readFileSync(`${shots}/ticket.pdf`).subarray(0, 4).toString()).toBe('%PDF')
  await page.locator('.phone .scroll').evaluate(e => { e.scrollTop = 0 }); await page.screenshot({ path: `${shots}/phone.png` }); expect(errors).toEqual([])
})
test('portrait phone gets a rotated landscape game with correct taps (M02 V02)', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }), page = await ctx.newPage(), errors = await boot(page); await seed(page); await jump(page, 106.70, 10.777, 13)
  const box = await page.evaluate(() => { const m = (window as never as { __map: { getContainer(): HTMLElement } }).__map.getContainer(); return [m.clientWidth, m.clientHeight] }); expect(box).toEqual([844, 390])
  const [x, y] = await at(page, 106.6985, 10.7713); await page.touchscreen.tap(390 - y, x); await expect(page.locator('.panel h2')).toHaveText('Saigon Central'); await page.screenshot({ path: `${shots}/portrait.png` })
  await page.locator('.panel').getByRole('button', { name: 'Đóng' }).click(); const n = (await state(page)).project.stations.length
  await page.getByRole('button', { name: 'New Station' }).tap(); const [a, b] = await at(page, 106.69, 10.785); await page.touchscreen.tap(390 - b, a); await page.getByLabel('Tên ga').fill('Ga dọc'); await page.getByRole('button', { name: 'Place' }).tap()
  const s = await state(page); expect(s.project.stations).toHaveLength(n + 1); expect(s.project.stations.at(-1).lng).toBeCloseTo(106.69, 3); expect(s.project.stations.at(-1).lat).toBeCloseTo(10.785, 3)
  await page.setViewportSize({ width: 844, height: 390 }); await expect(page.locator('.shell[data-rotated]')).toHaveCount(0); await page.waitForTimeout(300); await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'Phone' }).tap(); await page.screenshot({ path: `${shots}/mobile-phone.png` }); expect(errors).toEqual([]); await ctx.close()
})
test('night map keeps routes readable (V01)', async ({ page }) => {
  for (const h of [0, 12, 18]) { await boot(page, `?hour=${h}`); await seed(page); await jump(page, 106.70, 10.777, 13); await page.waitForTimeout(500); await page.screenshot({ path: `${shots}/hour-${h}.png` }) }
})
test('3D platform: signs, view limits, doors, floors, exit (S01 S02 S03)', async ({ page }) => {
  type S3 = { __s3d: { skip(s: number): void; stats(): { yaw: number; elapsed: number; calls: number; geometries: number } } }; const errors = await boot(page); await seed(page)
  await page.getByRole('button', { name: '3D View' }).click(); await page.waitForFunction(() => (window as never as S3).__s3d); await page.waitForTimeout(700)
  const go = (t: number) => page.evaluate(v => { const s = (window as never as S3).__s3d; s.skip(v - s.stats().elapsed) }, t), stats = () => page.evaluate(() => (window as never as S3).__s3d.stats())
  await page.screenshot({ path: `${shots}/3d-empty.png` }); await go(11.4); await page.waitForTimeout(150); await page.screenshot({ path: `${shots}/3d-arrive.png` }); await go(20); await page.waitForTimeout(200); await expect(page.locator('.now')).toContainText('Cửa đang mở'); await page.screenshot({ path: `${shots}/3d-open.png` })
  const drag = async (dx: number) => { await page.mouse.move(640, 400); await page.mouse.down(); await page.mouse.move(640 + dx, 400, { steps: 6 }); await page.mouse.up() }
  await drag(600); expect((await stats()).yaw).toBe(75); await page.screenshot({ path: `${shots}/3d-left.png` }); await drag(-600); await drag(-600); expect((await stats()).yaw).toBe(-75); await page.screenshot({ path: `${shots}/3d-right.png` })
  const g = (await stats()).geometries; for (let i = 0; i < 6; i++) { await page.locator('.lift button').nth(i % 3).click(); await page.waitForTimeout(260) } expect((await stats()).geometries).toBeLessThanOrEqual(g + 1); console.log('3D', JSON.stringify(await stats()))
  await page.getByRole('button', { name: 'Rời sân ga' }).click(); await expect(page.locator('.s3d')).toHaveCount(0); await page.getByRole('button', { name: '3D View' }).click(); await page.waitForTimeout(900); await expect(page.locator('.err')).toHaveCount(0); expect(errors).toEqual([])
})
