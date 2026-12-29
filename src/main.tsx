import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import './index.css';

if (typeof window !== 'undefined' && import.meta.env.PROD) {
  const checkFreshBuild = async () => {
    try {
      const res = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { build?: string };
      if (data.build && data.build !== __BUILD_STAMP__) {
        const lastReloaded = sessionStorage.getItem('meowlog_reloaded_build');
        if (lastReloaded === data.build) return;
        sessionStorage.setItem('meowlog_reloaded_build', data.build);
        const url = new URL(window.location.href);
        url.searchParams.set('v', data.build);
        window.location.replace(url.toString());
      }
    } catch {
      // ignore offline
    }
  };

  window.addEventListener('load', () => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .catch(() => undefined);
    }
    if ('caches' in window) {
      caches
        .keys()
        .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
        .catch(() => undefined);
    }
    void checkFreshBuild();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void checkFreshBuild();
    }
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
