import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { saw, startTracking } from '../../site/track';
import './salon.css';
import App from './App';

// The same quiet count as on every other page, so an idea that follows still belongs to its visit and its campaign. Nothing from the booking goes into it.
startTracking();
saw('salon');
const root = document.getElementById('root')!, app = <StrictMode><App /></StrictMode>;
if (root.firstElementChild) hydrateRoot(root, app); else createRoot(root).render(app);
