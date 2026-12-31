import fs from 'node:fs'
import path from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Connect, type Plugin } from 'vite'
/** Streams the PMTiles archive with HTTP ranges, so the large file can stay outside the repository. */
function tiles(file: string): Plugin {
  const mw: Connect.NextHandleFunction = (req, res, next) => {
    if (req.url?.split('?')[0] !== '/tiles/vietnam.pmtiles') return next()
    if (!fs.existsSync(file)) { res.statusCode = 404; return void res.end('Map archive not found. Set METRO_PMTILES in .env.local') }
    const size = fs.statSync(file).size, m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '')
    res.setHeader('Accept-Ranges', 'bytes'); res.setHeader('Content-Type', 'application/octet-stream'); res.setHeader('Cache-Control', 'public, max-age=86400')
    if (!m) { res.setHeader('Content-Length', size); if (req.method === 'HEAD') return void res.end(); return void fs.createReadStream(file).pipe(res) }
    const a = +m[1], b = Math.min(m[2] ? +m[2] : size - 1, size - 1)
    if (a > b) { res.statusCode = 416; return void res.end() }
    res.statusCode = 206; res.setHeader('Content-Range', `bytes ${a}-${b}/${size}`); res.setHeader('Content-Length', b - a + 1)
    fs.createReadStream(file, { start: a, end: b }).pipe(res)
  }
  return { name: 'metro-tiles', configureServer(s) { s.middlewares.use(mw) }, configurePreviewServer(s) { s.middlewares.use(mw) } }
}
export default defineConfig(({ mode }) => ({
  base: mode === 'pages' ? '/Metro-sandbox-v1/' : '/',
  plugins: [react(), tiles(path.resolve(loadEnv(mode, process.cwd(), 'METRO_').METRO_PMTILES ?? 'data-source/vietnam-z14.pmtiles'))],
  server: { port: 5317, strictPort: true }, preview: { port: 5318, strictPort: true },
  worker: { format: 'es' }, ...(mode === 'single' ? { publicDir: false, resolve: { alias: Object.fromEntries(['html2canvas', 'dompurify', 'canvg'].map(n => [n, path.resolve('src/data/stub.ts')])) } } : {}),
  // The single-file build inlines fonts and all lazy chunks; scripts/build-single.mjs then packs the rest.
  build: { target: 'es2022', chunkSizeWarningLimit: 4000, ...(mode === 'single' ? { outDir: 'dist-single', assetsInlineLimit: 1e8, cssCodeSplit: false, rolldownOptions: { output: { codeSplitting: false } } } : mode === 'pages' ? { outDir: 'dist-pages' } : {}) },
  test: { include: ['tests/unit/**/*.test.ts'] },
} as never))
