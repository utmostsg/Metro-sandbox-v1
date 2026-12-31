/** In the single-file build every binary sits in a <script type="text/plain" data-asset="/path"> tag. */
const tag = (path: string) => typeof document === 'undefined' ? null : document.querySelector(`script[data-asset="${path}"]`)
export const SINGLE = !!tag('/tiles/vietnam.pmtiles')
/** True where the bundled map is a reduced extract, so the full archive is offered. */
export const REDUCED = SINGLE || import.meta.env.MODE === 'pages'
/** Public files live under the site base, which is a sub-path on GitHub Pages. */
export const assetUrl = (path: string) => import.meta.env.BASE_URL + path.slice(1)
const cache = new Map<string, Uint8Array<ArrayBuffer>>()
export function embedded(path: string): Uint8Array<ArrayBuffer> | null {
  if (cache.has(path)) return cache.get(path)!
  const t = tag(path); if (!t) return null
  const s = atob(t.textContent!.trim()), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i)
  t.textContent = ''; cache.set(path, u); return u
}
export const assetBytes = async (path: string): Promise<ArrayBuffer> => {
  const e = embedded(path); if (e) return e.buffer
  const r = await fetch(assetUrl(path)); if (!r.ok) throw new Error(`Không tải được ${path}`); return r.arrayBuffer()
}
export const embeddedJson = (path: string) => { const e = embedded(path); return e && JSON.parse(new TextDecoder().decode(e)) }
