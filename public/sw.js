// Service worker mínimo: só deixa o painel "instalável" no celular.
// NÃO guarda nada em cache: os dados do painel exigem login e nunca ficam no aparelho (o modo offline é outra etapa, com regras próprias).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => { /* sem respondWith: o navegador faz o pedido normalmente */ });
