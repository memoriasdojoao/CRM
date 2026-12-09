/* CRM Santos - service worker
 * - A página (index.html) é sempre buscada na internet primeiro: abrir o app = pegar a versão mais nova.
 *   Sem internet (ou se demorar mais de 4 s), usa a última cópia guardada.
 * - Bibliotecas externas (Tailwind, Font Awesome, jsPDF): usa a cópia guardada e atualiza em segundo plano.
 * - Chamadas ao Google Apps Script (os dados dos clientes) NUNCA são interceptadas nem guardadas.
 * Ao publicar uma versão nova, troque VERSION abaixo: isso faz os celulares trocarem de versão na hora. */
const VERSION = '2026-12-09.1';
const CACHE = 'crm-santos-' + VERSION;
const PAGINA = new URL('index.html', self.registration.scope).href;
const CASA = ['index.html', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'];
const EXTERNOS = [
  'https://cdn.tailwindcss.com',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.5.31/jspdf.plugin.autotable.min.js'
];
const HOSTS = ['cdn.tailwindcss.com', 'cdnjs.cloudflare.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(CASA.map(u => c.add(new Request(new URL(u, self.registration.scope).href, { cache: 'reload' })).catch(() => {})));
    await Promise.all(EXTERNOS.map(u => c.add(new Request(u, { mode: 'no-cors' })).catch(() => {})));
    await self.skipWaiting();                      // a versão nova assume sem esperar fechar o app
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const nome of await caches.keys()) if (nome !== CACHE) await caches.delete(nome);
    await self.clients.claim();
  })());
});

async function paginaAtualizada() {
  const cache = await caches.open(CACHE);
  const rede = fetch(new Request(PAGINA, { cache: 'no-cache' })).then(r => { if (r.ok) cache.put(PAGINA, r.clone()); return r; });
  rede.catch(() => {});
  try { return await Promise.race([rede, new Promise((_, no) => setTimeout(no, 4000))]); }
  catch (_) { return (await cache.match(PAGINA)) || rede; }
}

async function cacheEAtualiza(req) {
  const cache = await caches.open(CACHE);
  const guardado = await cache.match(req);
  const rede = fetch(req).then(r => { if (r && (r.ok || r.type === 'opaque')) cache.put(req, r.clone()); return r; }).catch(() => null);
  return guardado || (await rede) || Response.error();
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;                // gravações (POST) vão direto para a internet
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    const ehPagina = req.mode === 'navigate' || url.pathname === new URL(PAGINA).pathname || url.pathname === new URL('./', PAGINA).pathname;
    e.respondWith(ehPagina ? paginaAtualizada() : cacheEAtualiza(req));
  } else if (HOSTS.includes(url.hostname)) {
    e.respondWith(cacheEAtualiza(req));
  }                                                // qualquer outro endereço (Apps Script etc.): não mexe
});
