/* HVAC EGYPT — offline shell service worker */
var VERSION = 'hv-eg-2026-12-25-4';
var CACHE = 'hv-shell-' + VERSION;
var ASSETS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon-180.png',
  'icons/favicon-32.png'
];

function notifyClients() {
  return self.clients.matchAll({ type: 'window' }).then(function (cs) {
    cs.forEach(function (c) { try { c.postMessage({ type: 'hv-new-build' }); } catch (e) {} });
  });
}

async function serveNav(req) {
  const c = await caches.open(CACHE);
  const cached = await c.match('index.html');
  if (cached) return cached;
  try {
    const r = await fetch(req);
    if (r && r.ok) await c.put('index.html', r.clone());
    return r;
  } catch (err) {
    return (await c.match('./')) || Response.error();
  }
}

async function revalidate(req) {
  const c = await caches.open(CACHE);
  const cached = await c.match('index.html');
  if (!cached) return;
  try {
    const r = await fetch(req.url, { cache: 'no-store' });
    if (!r || !r.ok) return;
    const fresh = await r.clone().text();
    const old = await cached.text();
    await c.put('index.html', r.clone());
    if (fresh !== old) await notifyClients();
  } catch (err) {}
}

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      return c.addAll(ASSETS);
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        if (k !== CACHE && k.indexOf('hv-shell-') === 0) return caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  /* Supabase (auth + data) and anything else off-origin: always straight to the network,
     so the app's own queue-and-sync logic decides what happens offline. */
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    e.waitUntil(revalidate(req));
    e.respondWith(serveNav(req));
    return;
  }

  e.respondWith(
    caches.match(req).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (r) {
        if (r && r.ok && r.type === 'basic') {
          var copy = r.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return r;
      });
    })
  );
});
