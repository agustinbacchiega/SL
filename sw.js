const CACHE = 'sistema-v38';
const ASSETS = ['./', 'index.html', 'style.css', 'js/01-data.js', 'js/02-state.js', 'js/03-core.js', 'js/04-activities.js', 'js/05-gear.js', 'js/06-progress.js', 'js/07-modes.js', 'js/07b-akademiya.js', 'js/08-render.js', 'js/09-input.js', 'js/10-boot.js', 'js/11-tree.js', 'js/12-domains.js', 'js/13-content.js', 'js/14-insight.js', 'js/15-endgame.js', 'js/16-life.js', 'js/vendor/supabase.js', 'js/online/online-config.js', 'js/online/online-client.js', 'js/online/online-sync.js', 'js/online/online-auth.js', 'js/online/online-profile.js', 'js/online/online-rankings.js', 'js/online/online-guilds.js', 'js/online/online-missions.js', 'js/online/online-ui.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'manifest-varka.webmanifest', 'icons/icon-varka.svg', 'icons/icon-varka-192.png', 'icons/icon-varka-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Network first for app files (so updates arrive), cache fallback for offline.
// Only the app itself and its font are handled here. Everything else, the ONLINE backend
// above all, goes straight to the network and is never stored.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url), same = url.origin === location.origin;
  if (!same && !/^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) return;
  e.respondWith(
    (same ? fetch(e.request.url, { cache: 'no-cache' }) : fetch(e.request))
      .then((res) => {
        if (res.ok && (res.type === 'basic' || res.type === 'cors')) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(same ? url.origin + url.pathname : e.request, copy)); // without ?parameters
        }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || (same ? caches.match('./') : Response.error())))
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((cs) => (cs[0] ? cs[0].focus() : self.clients.openWindow('./'))));
});
