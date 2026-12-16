import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource-variable/archivo/wdth.css';
import App from './App';
import './portal.css';

// Safari on a phone only shows a pressed button when somebody listens for touches.
addEventListener('touchstart', () => {}, { passive: true });
ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);
