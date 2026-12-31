import { FileSource, PMTiles, type Source } from 'pmtiles'
import { CONFIG } from '../data/config'
import { assetUrl, embedded, SINGLE } from '../data/embedded'
class Memory implements Source {
  constructor(private u: Uint8Array<ArrayBuffer>) {}
  getKey() { return 'embedded-vietnam' }
  async getBytes(o: number, n: number) { return { data: this.u.buffer.slice(o, o + n) } }
}
const make = () => new PMTiles(SINGLE ? new Memory(embedded(CONFIG.TILES_URL)!) : new URL(assetUrl(CONFIG.TILES_URL), typeof location === 'undefined' ? 'http://localhost' : location.href).href)
let current = make()
const listeners = new Set<(a: PMTiles) => void>()
export const archive = () => current
export const archiveUrl = () => 'pmtiles://' + current.source.getKey()
export const onArchive = (f: (a: PMTiles) => void) => { listeners.add(f); return () => void listeners.delete(f) }
/** Swaps in a detailed archive chosen by the player. It is read in place and never copied or uploaded. */
export async function useArchiveFile(f: File) {
  const a = new PMTiles(new FileSource(f)), h = await a.getHeader(), layers = ((await a.getMetadata()) as { vector_layers?: { id: string }[] }).vector_layers ?? []
  if (h.tileType !== 1 || !['water', 'earth', 'roads'].every(l => layers.some(x => x.id === l)) || h.minLon > 105 || h.maxLon < 108) throw new Error('File này không phải bản đồ Việt Nam của game.')
  current = a; listeners.forEach(l => l(a)); return h.maxZoom
}
