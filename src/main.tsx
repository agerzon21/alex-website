import { lazy, StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import './site/archivo.css'
import App from './App'
import './site/base.css'
import './site/site.css'
import './site/fit.css'
import './site/story.css'
import './site/stack.css'
import './site/inbox.css'
import './site/bands.css'
import './site/reach.css'
import './site/read.css'
import { AD } from './site/ads'
import { remember } from './site/send'
import { closeKeyboard } from './site/keyboard'
import { reach } from './site/reach'
import { shine } from './site/shine'
import { pull } from './site/pull'

// Only the home page has the inbox, below the first screen, so its script comes after this one and never on the pages for ads. Until then, or if it can't be loaded, the inbox stands there as drawn.
const Inbox = lazy(() => import('./site/OneInbox').catch(() => new Promise<never>(() => {})))
const root = document.getElementById('root')!, app = <StrictMode><App Inbox={Inbox} /></StrictMode>
// The built pages arrive already drawn (see prerender.ts) and only come to life here. The dev server sends an empty page,
// and a page drawn for another ad campaign is drawn again.
if (root.firstElementChild && root.dataset.page === (AD ?? '')) hydrateRoot(root, app, import.meta.env.DEV ? { onRecoverableError: (e) => console.error(e) } : undefined)
else { remember(); createRoot(root).render(app) }
closeKeyboard()
reach()
shine()
pull()
import('./site/fonts.css')
if (!AD) import('./site/stories.css')
