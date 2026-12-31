import { useEffect, useMemo, useRef, useState } from 'react'
import { get, set, useStore } from '../data/store'
import { inkOn } from '../domain/colors'
import { linesAt } from '../domain/project'
import { pickEdges } from '../map/lanes'
import { attachGestures } from '../ui/viewport'
import { layout } from './layout'
const d = (p: [number, number][]) => 'M' + p.map(q => q.map(v => v.toFixed(1)).join(' ')).join('L')
export function SchematicView({ width, height }: { width: number; height: number }) {
  const project = useStore(s => s.project)!, selection = useStore(s => s.selection), svg = useRef<SVGSVGElement>(null)
  const g = useMemo(() => layout(project), [project.id, project.revision])
  const fit = () => { const [a, b, c, e] = g.box, k = Math.min(1.5, (width - 220) / Math.max(1, c - a), (height - 190) / Math.max(1, e - b)); return { k, x: width / 2 - (a + c) / 2 * k, y: height / 2 - (b + e) / 2 * k } }
  const [v, setV] = useState(fit), live = useRef({ v, g }); live.current = { v, g }
  useEffect(() => setV(fit()), [project.id, width, height, project.stations.length])
  useEffect(() => attachGestures(svg.current!, {
    pan: (dx, dy) => setV(o => ({ ...o, x: o.x + dx, y: o.y + dy })),
    zoom: (f, x, y) => setV(o => { const k = Math.max(0.12, Math.min(4, o.k * f)), r = k / o.k; return { k, x: x - (x - o.x) * r, y: y - (y - o.y) * r } }),
    tap: (px, py) => {
      const { v, g } = live.current, x = (px - v.x) / v.k, y = (py - v.y) / v.k; let st = '', best = 20 / v.k
      for (const [id, n] of g.nodes) { const e = Math.hypot(n.x - x, n.y - y); if (e < best) { best = e; st = id } }
      if (st) return set({ selection: { type: 'station', id: st }, configuring: false, panel: 'none' })
      const e = pickEdges(px, py, g.edges.map(q => ({ id: q.id, pts: q.pts.map(([a, b]) => [a * v.k + v.x, b * v.k + v.y]) })))
      set({ configuring: false, ...(e.length ? { panel: 'none' as const } : {}), selection: !e.length ? null : e.length > 1 ? { type: 'choose', ids: e } : { type: get().project!.railEdges.some(r => r.id === e[0]) ? 'rail' : 'walk', id: e[0] } })
    },
  }), [])
  const on = new Set(selection?.type === 'choose' ? selection.ids : selection ? [selection.id] : []), line = new Map(project.lines.map(l => [l.id, l]))
  return <svg ref={svg} className="layer schematic" width={width} height={height} role="application" aria-label="Sơ đồ giản lược">
    <g transform={`translate(${v.x} ${v.y}) scale(${v.k})`}>
      {g.edges.map(e => on.has(e.id) && <path key={e.id} d={d(e.pts)} className="s-hl" />)}
      {g.edges.map(e => e.type === 'rail'
        ? <path key={e.id} d={d(e.pts)} stroke={line.get(e.lineId!)!.displayColor} className="s-rail" data-edge={e.id} />
        : <g key={e.id} data-edge={e.id}><path d={d(e.pts)} className="s-walk-case" /><path d={d(e.pts)} className="s-walk" /></g>)}
      {g.edges.map(e => { const l = e.lineId ? line.get(e.lineId)! : null; if (l?.identifierType !== 'number') return null
        const i = Math.floor((e.pts.length - 2) / 2), a = e.pts[i], b = e.pts[i + 1], t = 0.5 + e.offset * 0.016, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, w = 10 + l.identifier.length * 7
        return <g key={e.id}><rect x={x - w / 2} y={y - 9} width={w} height={18} fill={l.displayColor} stroke="#fff" /><text x={x} y={y + 5} textAnchor="middle" className="s-num" fill={inkOn(l.displayColor)}>{l.identifier}</text></g> })}
      {project.stations.map(s => { const n = g.nodes.get(s.id)!, hub = linesAt(project, s.id).length > 1
        return <g key={s.id}><circle cx={n.x} cy={n.y} r={hub ? 11 : 7.5} className={`s-node ${on.has(s.id) ? 'on' : ''}`} />{hub && <circle cx={n.x} cy={n.y} r={4} className="s-dot" />}
          <text x={n.label.x} y={n.label.y} textAnchor={n.label.anchor} className="s-name">{s.name}</text></g> })}
    </g>
  </svg>
}
