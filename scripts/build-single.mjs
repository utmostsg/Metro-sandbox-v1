// Packs dist-single/ plus every binary into one HTML file. Usage: npm run build:single
import fs from 'node:fs'
import path from 'node:path'
import { loadEnv } from 'vite'
const env = loadEnv('single', process.cwd(), 'METRO_'), map = env.METRO_PMTILES_MINI ?? 'data-source/vietnam-mini.pmtiles', D = 'dist-single'
const html = fs.readFileSync(D + '/index.html', 'utf8'), files = fs.readdirSync(D + '/assets'), worker = files.find(f => /worker.*\.js$/.test(f)), mains = files.filter(f => f.endsWith('.js') && f !== worker)
if (mains.length !== 1 || !worker) throw new Error('Expected one main script and one worker, found: ' + files)
const js = fs.readFileSync(`${D}/assets/${mains[0]}`, 'utf8').replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--'), css = files.filter(f => f.endsWith('.css')).map(f => fs.readFileSync(`${D}/assets/${f}`, 'utf8')).join('\n')
const assets = { '/tiles/vietnam.pmtiles': map, '/worker.js': `${D}/assets/${worker}` }
for (const f of ['geo/vietnam.json', 'geo/outside.json', 'geo/outside-land.json', 'fonts/Overpass-400.ttf', 'fonts/Overpass-700.ttf', '3d/station.glb', '3d/train.glb']) assets['/' + f] = 'public/' + f
const tags = Object.entries(assets).map(([k, f]) => `<script type="text/plain" data-asset="${k}">${fs.readFileSync(f).toString('base64')}</script>`).join('\n')
const head = html.replace(/<script type="module"[^>]*><\/script>/g, '').replace(/<link rel="(stylesheet|modulepreload)"[^>]*>/g, '')
const out = head.replace('</head>', () => `<style>${css}</style></head>`).replace('</body>', () => `<noscript>Metro Sandbox cần JavaScript.</noscript>\n${tags}\n<script type="module">${js}</script></body>`)
if (/url\((?!["']?(data:|#|%23))[^)]*\)/.test(css)) console.warn('CSS still points at an external file')
fs.mkdirSync('release', { recursive: true }); fs.writeFileSync(path.join('release', 'Metro-Sandbox.html'), out); console.log('release/Metro-Sandbox.html', (fs.statSync('release/Metro-Sandbox.html').size / 1048576).toFixed(1) + ' MB')
