import React from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './App.jsx';
import gsap from 'gsap';
import './styles/index.css';

// animations follow wall-clock time even when a frame takes long (heavy 3D builds), so nothing stays half-faded
gsap.ticker.lagSmoothing(0);

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </React.StrictMode>
);
