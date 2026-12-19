import React from 'react';
import ReactDOM from 'react-dom/client';
import '../site/archivo.css';
import App from './App';
import '../site/gold.css';
import './portal.css';
import '../forced.css';
import { keepFocus } from '../shared/focus';
import { shine } from '../site/shine';
import { pull } from '../site/pull';
import { catchOffer, linksOut, listen } from './push';

// Safari on a phone only shows a pressed button when somebody listens for touches.
addEventListener('touchstart', () => {}, { passive: true });
const root = document.getElementById('root')!;
keepFocus(root);
// The portal as an app on the Home Screen (push.ts): Chrome's install dialog is kept for the hint, links that leave open in the browser, and a tap on a notification finds its place.
catchOffer(); linksOut(); listen();
shine();
pull();
ReactDOM.createRoot(root).render(<React.StrictMode><App /></React.StrictMode>);
