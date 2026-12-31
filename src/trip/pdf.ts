import { jsPDF } from 'jspdf'
import { CONFIG } from '../data/config'
import { assetBytes } from '../data/embedded'
import { rgb } from '../domain/colors'
import { fmtDate, fmtDur, fmtKm, fmtTime, fmtVnd } from '../time/clock'
import type { Ticket } from './route'
const b64 = async (url: string) => {
  const u = new Uint8Array(await assetBytes(url)); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s)
}
let fonts: Promise<[string, string]> | null = null
const INK: [number, number, number] = [20, 23, 26], SUB: [number, number, number] = [90, 98, 105], GOLD: [number, number, number] = [242, 194, 48]
export async function ticketPdf(t: Ticket): Promise<{ blob: Blob; file: string; pages: number }> {
  const [reg, bold] = await (fonts ??= Promise.all([b64('/fonts/Overpass-400.ttf'), b64('/fonts/Overpass-700.ttf')]).catch(e => { fonts = null; throw e }))
  const d = new jsPDF({ unit: 'mm', format: 'a4' }), L = 18, R = 192, W = R - L, p = t.plan
  d.addFileToVFS('o.ttf', reg); d.addFont('o.ttf', 'O', 'normal'); d.addFileToVFS('b.ttf', bold); d.addFont('b.ttf', 'O', 'bold')
  d.setProperties({ title: `MRT Journey Certificate ${t.id}`, creator: CONFIG.GAME_NAME })
  const text = (s: string, x: number, y: number, size = 10, o: { b?: boolean; c?: [number, number, number]; align?: 'left' | 'right' | 'center'; w?: number } = {}) => {
    d.setFont('O', o.b ? 'bold' : 'normal'); d.setFontSize(size); d.setTextColor(...(o.c ?? INK))
    const lines = o.w ? d.splitTextToSize(s, o.w) as string[] : [s]; d.text(lines, x, y, { align: o.align ?? 'left' }); return y + lines.length * size * 0.42
  }
  const rule = (y: number, dash = false) => { d.setDrawColor(...(dash ? SUB : INK)); d.setLineWidth(dash ? 0.2 : 0.5); d.setLineDashPattern(dash ? [1.2, 1] : [], 0); d.line(L, y, R, y); d.setLineDashPattern([], 0) }
  const frame = () => { d.setDrawColor(...INK); d.setLineWidth(0.8); d.rect(9, 9, 192, 279); d.setLineWidth(0.25); d.rect(11, 11, 188, 275); d.setFillColor(...GOLD); d.rect(11, 11, 188, 5, 'F'); d.setFillColor(...INK); for (let x = 14; x < 198; x += 4) d.circle(x, 13.5, 0.75, 'F') }
  let y = 0
  const columns = () => { rule(y); y += 5; text('Chặng', L, y, 9, { b: true }); text('Km', 134, y, 9, { b: true, align: 'right' }); text('Thời gian', 162, y, 9, { b: true, align: 'right' }); text('Giá', R, y, 9, { b: true, align: 'right' }); y += 2; rule(y); y += 6 }
  const room = (h: number, table = true) => { if (y + h < 274) return; d.addPage(); frame(); text(`${t.id}, tiếp theo`, L, 25, 9, { c: SUB }); y = 29; if (table) columns() }

  frame(); text(`${CONFIG.GAME_NAME}, mạng ${t.projectName}`, L, 27, 11, { c: SUB, w: W })
  text('MRT Journey Certificate', L, 40, 27, { b: true }); text('Vé hành trình mô phỏng', L, 48, 14)
  text('SIMULATION — NOT VALID FOR REAL TRAVEL', L, 55, 10, { b: true, c: [185, 47, 24] })
  y = 66; text('Cấp cho', L, y, 9, { c: SUB }); text('Mã vé', 130, y, 9, { c: SUB }); y = Math.max(text(t.player, L, y + 8, 19, { b: true, w: 104 }), text(t.id, 130, y + 7, 11, { b: true })) + 1
  text(`Cấp lúc ${fmtTime(t.issuedAt)} ${fmtDate(t.issuedAt)} (${CONFIG.TIME_ZONE})`, L, y, 9, { c: SUB }); y += 6; rule(y, true); y += 7
  text('Khởi hành dự kiến', L, y, 9, { c: SUB }); text('Đến nơi ước tính', 76, y, 9, { c: SUB }); text('Tổng tiền', R, y, 9, { c: SUB, align: 'right' }); y += 9
  text(fmtTime(t.departAt), L, y, 21, { b: true }); text(fmtTime(t.arriveAt), 76, y, 21, { b: true }); text(fmtVnd(p.costVnd), R, y, 21, { b: true, align: 'right' }); y += 5
  text(fmtDate(t.departAt), L, y, 10); text(fmtDate(t.arriveAt), 76, y, 10); text(`${p.hops} ga tính phí × ${fmtVnd(CONFIG.FARE_PER_HOP_VND)}`, R, y, 10, { align: 'right' }); y += 7
  y = text(`${p.originStation} → ${p.destinationStation}. Tổng ${fmtKm(p.km)}, ${fmtDur(p.seconds)}, ${p.transfers} lần chuyển tuyến.`, L, y, 11, { w: W }) + 4; columns()
  for (const l of p.legs) {
    const title = l.kind === 'ride' ? `${l.label}: ${l.from} → ${l.to}` : l.kind === 'transfer' ? `Đổi tuyến tại ${l.from}` : `Đi bộ: ${l.from} → ${l.to}`
    d.setFont('O', 'bold'); d.setFontSize(10.5); const n = (d.splitTextToSize(title, 92) as string[]).length; room(n * 4.6 + (l.kind === 'ride' ? 10 : 4))
    if (l.kind === 'ride') { d.setFillColor(...rgb(l.color)); d.rect(L, y - 3.6, 2.2, n * 4.6 + 0.6, 'F') }
    const next = text(title, L + 5, y, 10.5, { b: l.kind === 'ride', w: 92 })
    if (l.km) text(fmtKm(l.km), 134, y, 10, { align: 'right' }); text(fmtDur(l.seconds), 162, y, 10, { align: 'right' }); text(fmtVnd(l.costVnd), R, y, 10.5, { b: l.kind === 'ride', align: 'right' }); y = next + 1.5
    if (l.kind === 'ride') for (const [i, h] of l.hops.entries()) { room(6); const e = text(`${i + 1}. ${h.from} → ${h.to}`, L + 9, y, 9, { c: SUB, w: 86 }); text(fmtKm(h.km), 134, y, 9, { c: SUB, align: 'right' }); text(fmtDur(h.seconds), 162, y, 9, { c: SUB, align: 'right' }); text(fmtVnd(h.costVnd), R, y, 9, { c: SUB, align: 'right' }); y = e + 1.2 }
    rule(y - 1, true); y += 5
  }
  room(56, false); rule(y - 3); y += 4; text('Tổng cộng', L, y, 13, { b: true }); text(fmtKm(p.km), 134, y, 11, { b: true, align: 'right' }); text(fmtDur(p.seconds), 162, y, 11, { b: true, align: 'right' }); text(fmtVnd(p.costVnd), R, y, 13, { b: true, align: 'right' })
  y += 9; text('Thời gian, quãng đường và giá là ước tính trong game, theo đường chim bay.', L, y, 9, { c: SUB }); y += 20
  // Original seal and pen stroke for the fictional operator.
  d.setDrawColor(...INK); d.setLineWidth(0.7); d.circle(L + 14, y, 13); d.setLineWidth(0.25); d.circle(L + 14, y, 11.3); d.setLineWidth(2); d.line(L + 6, y, L + 22, y); d.setFillColor(...GOLD); d.setLineWidth(1); d.circle(L + 14, y, 4, 'FD')
  d.setLineWidth(0.6); d.lines([[4, -11, 7, -9, 6, 1], [-1, 8, -5, 8, -2, 1], [4, -8, 7, -7, 7, -1], [0, 5, 4, 2, 6, -2], [2, -3, 3, 4, 7, 1], [6, -4, 9, 1, 18, -4]], 128, y + 1); d.setLineWidth(0.3); d.line(122, y + 6, R, y + 6)
  text(CONFIG.SIGNATURE, 122, y + 11, 11, { b: true }); text('Authorized in-game', 122, y + 16, 9, { c: SUB })
  const pages = d.getNumberOfPages(); for (let i = 1; i <= pages; i++) { d.setPage(i); text(`${i}/${pages}`, R, 282, 8, { c: SUB, align: 'right' }) }
  const slug = t.player.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'player'
  return { blob: d.output('blob'), file: `metro-ticket-${slug}-${new Date(t.issuedAt).toISOString().slice(0, 16).replace(/[:T]/g, '')}.pdf`, pages }
}
