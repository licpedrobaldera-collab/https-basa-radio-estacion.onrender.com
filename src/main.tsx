import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Register PWA Service Worker for Android, iPhone, and Desktop offline/install support
registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(<App />);
