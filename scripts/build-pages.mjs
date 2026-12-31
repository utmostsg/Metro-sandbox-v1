// Adds the reduced map to dist-pages/ and marks it as a plain static site.
import fs from 'node:fs'
import { loadEnv } from 'vite'
const map = loadEnv('pages', process.cwd(), 'METRO_').METRO_PMTILES_PAGES ?? 'data-source/vietnam-pages.pmtiles'
if (fs.statSync(map).size > 100e6) throw new Error('GitHub rejects files over 100 MB')
fs.mkdirSync('dist-pages/tiles', { recursive: true }); fs.copyFileSync(map, 'dist-pages/tiles/vietnam.pmtiles'); fs.writeFileSync('dist-pages/.nojekyll', '')
console.log('dist-pages ready')
