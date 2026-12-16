import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import '@fontsource-variable/archivo/wdth.css'
import App from './App'
import './site/base.css'
import './site/site.css'
import './site/fit.css'
import { AD } from './site/ads'
import { remember } from './site/send'

const root = document.getElementById('root')!, app = <StrictMode><App /></StrictMode>
// The built pages arrive already drawn (see prerender.ts) and only come to life here. The dev server sends an empty page,
// and a page drawn for another ad campaign is drawn again.
if (root.firstElementChild && root.dataset.page === (AD ?? '')) hydrateRoot(root, app, import.meta.env.DEV ? { onRecoverableError: (e) => console.error(e) } : undefined)
else { remember(); createRoot(root).render(app) }
import('./site/fonts.css')
