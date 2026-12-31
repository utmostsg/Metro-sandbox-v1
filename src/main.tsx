import { createRoot } from 'react-dom/client'
import '@fontsource/overpass/400.css'
import '@fontsource/overpass/700.css'
import './ui/style.css'
import { App } from './ui/App'
createRoot(document.getElementById('root')!).render(<App />)
if (import.meta.env.DEV) void Promise.all([import('./data/store'), import('./domain/project'), import('./map/validate'), import('./trip/route'), import('./trip/pdf')]).then(([S, D, V, R, P]) => Object.assign(window, { __dev: { S, D, V, R, P } }))
