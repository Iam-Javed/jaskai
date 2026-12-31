// Keeps the app's own files on the device, so it opens at once, even on a slow network. Answers and accounts always
// come from the server. The version must change with every release (a test checks it): then all files are fetched again.
const V = 'jaskai-4.8.1';
const FILES = ['/', '/app.css', '/account.js', '/greet.js', '/app.js', '/hear.js', '/ear.js', '/net.js', '/privacy.js', '/modes.js', '/side.js', '/apps.js', '/agent.js', '/tools.js', '/device.js', '/models.js', '/local.html', '/local.js', '/local/wllama-4.1.0.js', '/paint.js', '/improve.js', '/keys.js', '/voice.js', '/memory.js', '/check.js', '/code.js', '/project.js', '/tasks.js', '/song.js', '/player.js', '/voices.js', '/orb.js', '/festive.js', '/festivals.js', '/scenes.js', '/sound.js', '/tap.js', '/icon-192.png', '/logo.svg', '/app.webmanifest'];
addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('jaskai-') && k !== V).map(k => caches.delete(k)))).then(() => clients.claim())));
addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || !FILES.includes(u.pathname)) return;
  e.respondWith(caches.open(V).then(c => c.match(u.pathname)).then(r => r || fetch(e.request)));
});
