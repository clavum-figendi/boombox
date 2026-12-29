const PREFIX = `boombox-${encodeURIComponent(new URL(self.registration.scope).pathname)}-`;
const CACHE = PREFIX + '1.4.2';
const FILES = ['./', './index.html', './styles.css', './js/early.js', './js/boot.js', './js/app.js', './js/engine.js', './js/code.js', './js/variation.js', './js/track-format.js', './js/track-store.js', './js/tracks-ui.js', './js/history.js', './js/canvas.js', './js/pattern-tools.js', './vendor/fflate.js', './vendor/fflate-LICENSE.txt', './icon.svg', './manifest.webmanifest', './LICENSE.txt'];
const urls = FILES.map(p => new URL(p, self.registration.scope).href);
async function check() {
  // addAll() keeps only complete, successful responses, so the keys tell whether everything is here.
  const c = await caches.open(CACHE), held = new Set((await c.keys()).map(r => r.url)), missing = urls.filter(u => !held.has(u));
  return {ready:missing.length === 0, missing, total:urls.length, version:CACHE};
}
async function save() {
  const c = await caches.open(CACHE), report = await check();
  if (report.missing.length) await c.addAll(report.missing.map(u => new Request(u, {cache:'no-cache'})));
  return check();
}
self.addEventListener('install', e => e.waitUntil((async () => { if (!(await save()).ready) throw Error('Incomplete cache'); await self.skipWaiting(); })()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  if ((await check()).ready) for (const n of await caches.keys()) if (n.startsWith(PREFIX) && n !== CACHE) await caches.delete(n);
  await self.clients.claim();
})()));
self.addEventListener('message', e => {
  if (!e.data || !['CHECK_OFFLINE','SAVE_OFFLINE'].includes(e.data.type)) return;
  e.waitUntil((async () => { let r; try { r = await (e.data.type === 'SAVE_OFFLINE' ? save() : check()); } catch (err) { r = {...await check(),error:String(err.message)}; } if (e.ports[0]) e.ports[0].postMessage(r); })());
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  // Navigation requests can retain a fragment even though HTTP never sends it.
  // Track links must resolve to the same cached document when disconnected.
  u.hash = '';
  if (u.origin !== self.location.origin || !urls.includes(u.href)) return;
  e.respondWith((async () => { const c = await caches.open(CACHE); return await c.match(e.request, {ignoreVary:true}) || fetch(e.request); })());
});
