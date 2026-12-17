import React from 'react';
import ReactDOM from 'react-dom/client';
import '../site/archivo.css';
import App from './App';
import '../site/gold.css';
import './portal.css';
import '../forced.css';
import { keepFocus } from '../shared/focus';

// Safari on a phone only shows a pressed button when somebody listens for touches.
addEventListener('touchstart', () => {}, { passive: true });
const root = document.getElementById('root')!;
keepFocus(root);
ReactDOM.createRoot(root).render(<React.StrictMode><App /></React.StrictMode>);
