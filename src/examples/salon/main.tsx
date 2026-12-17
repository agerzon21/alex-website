import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { saw, startTracking } from '../../site/track';
import './salon.css';
import '../../forced.css';
import App from './App';

// Somebody quick can leave the page for ads before its links know the campaign. The address they came from still does.
try { const from = new URL(document.referrer); if (!location.search && from.origin === location.origin && from.pathname === '/build' && from.search) history.replaceState(null, '', location.pathname + from.search + location.hash); } catch { /* no page before this one */ }
// The same quiet count as on every other page, so an idea that follows still belongs to its visit and its campaign. Nothing from the booking goes into it.
startTracking();
saw('salon');
const root = document.getElementById('root')!, app = <StrictMode><App /></StrictMode>;
if (root.firstElementChild) hydrateRoot(root, app); else createRoot(root).render(app);
