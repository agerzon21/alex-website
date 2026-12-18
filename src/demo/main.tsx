import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import './demo.css';
import App from './App';

// No tracking and no requests: these pages are for showing on a call, and everything in them is made up.
const root = document.getElementById('root')!, app = <StrictMode><App path={location.pathname} /></StrictMode>;
if (root.firstElementChild) hydrateRoot(root, app); else createRoot(root).render(app);
