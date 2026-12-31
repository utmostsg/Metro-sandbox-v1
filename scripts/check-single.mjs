// Walks the main flow in release/Metro-Sandbox.html, opened from disk with the network cut.
// Set CHECK_URL to run the same flow against a hosted copy. Optional argument: a detailed .pmtiles file.
import { chromium } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
const url = process.env.CHECK_URL
const b = await chromium.launch({ channel: 'msedge', args: ['--ignore-gpu-blocklist', '--use-angle=d3d11'] }), out = {}, err = [], net = []
fs.mkdirSync('.shots', { recursive: true })
try {
  const c = await b.newContext({ viewport: { width: 1280, height: 720 }, offline: !url }), p = await c.newPage(); p.setDefaultTimeout(9000)
  p.on('pageerror', e => err.push(e.message)); p.on('console', m => m.type() === 'error' && err.push(m.text())); p.on('response', r => { if (/pmtiles/.test(r.url())) out.tiles = [...new Set([...(out.tiles ?? []), r.status()])]; if (r.status() >= 400) err.push(r.status() + ' ' + r.url()) }); p.on('request', r => /^https?:/.test(r.url()) && !(url && r.url().startsWith(new URL(url).origin)) && net.push(r.url()))
  const t = Date.now(); await p.goto(url ?? pathToFileURL(path.resolve('release/Metro-Sandbox.html')).href); await p.getByLabel('Tên map mới').waitFor(); out.openMs = Date.now() - t; await p.waitForTimeout(2500); await p.screenshot({ path: '.shots/s-library.png' })
  await p.getByLabel('Tên map mới').fill('Thử'); await p.getByRole('button', { name: 'New Map' }).click(); await p.getByRole('button', { name: 'New Station' }).click()
  const tap = async (x, y) => { await p.mouse.click(x, y); await p.waitForTimeout(700); return (await p.locator('.panel .body').innerText()).slice(0, 60) }
  out.sea = await tap(1000, 300); out.land = await tap(590, 130); await p.getByLabel('Tên ga').fill('Bắc Central'); await p.getByRole('button', { name: 'Place' }).click(); await p.waitForTimeout(700)
  await p.reload(); await p.getByRole('button', { name: /^Thử/ }).waitFor(); out.persisted = true
  await p.locator('input[accept=".json"]').setInputFiles('tests/fixtures/saigon-demo.metro.json'); await p.waitForTimeout(300)
  await p.getByRole('button', { name: 'Directory' }).click(); await p.getByRole('button', { name: /^Saigon Central/ }).click(); await p.waitForTimeout(2200); await p.screenshot({ path: '.shots/s-map.png' })
  await p.getByRole('button', { name: 'New Station' }).click(); out.river = await tap(730, 295); out.bank = await tap(600, 330); await p.keyboard.press('Escape')
  await p.getByRole('button', { name: 'Phone' }).click(); await p.getByRole('button', { name: /^From/ }).click(); await p.mouse.click(560, 420); await p.getByRole('button', { name: /^To/ }).click(); await p.mouse.click(820, 200); await p.getByRole('button', { name: 'Search' }).click()
  await p.getByLabel('Player').fill('Trẫm'); await p.getByRole('button', { name: 'Export Ticket' }).click(); const dl = p.waitForEvent('download'); await p.getByRole('link', { name: 'Tải vé PDF' }).click(); const f = await dl; await f.saveAs('.shots/s-ticket.pdf'); out.pdf = fs.statSync('.shots/s-ticket.pdf').size
  await p.getByRole('button', { name: '3D View' }).click(); await p.waitForTimeout(3000); out.scene = await p.locator('.now').textContent(); await p.screenshot({ path: '.shots/s-3d.png' }); await p.getByRole('button', { name: 'Rời sân ga' }).click()
  if (process.argv[2]) { await p.getByRole('button', { name: 'Về danh sách map' }).click(); await p.locator('input[accept=".pmtiles"]').setInputFiles(process.argv[2]); await p.getByText('Đang dùng bản đồ chi tiết').waitFor(); await p.getByRole('button', { name: /^Sài Gòn/ }).first().click(); await p.waitForTimeout(2500); await p.screenshot({ path: '.shots/s-detail.png' }); out.detail = true }
} catch (e) { out.failed = e.message.slice(0, 600) } finally { await b.close(); console.log(JSON.stringify({ ...out, err, net }, null, 1)) }
