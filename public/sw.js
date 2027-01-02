const C='cuaderno-v6';
const BASE=['/','/yo.js','/portada.js','/api/yo/notas','/api/yo/lienzo','/api/data','/manifest.webmanifest','/icon-192.png','/movil.js','/buscador.js','/transcripciones.js','/videos.js','/progreso.js','/plan.js','/addnote.js','/copia.js','/informacion.js','/notas-extra.js'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(BASE)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(clients.claim()));
// Primero internet (así siempre ves lo último); sin conexión, la copia guardada.
self.addEventListener('fetch',e=>{
  const q=e.request,u=new URL(q.url);
  if(q.method!=='GET'||u.origin!==location.origin||/^\/api\/(backup|import)/.test(u.pathname))return;
  e.respondWith((async()=>{
    const c=await caches.open(C);
    try{
      const r=await fetch(q);
      if(r.status===200)c.put(q,r.clone()).catch(()=>{});
      return r;
    }catch(err){
      const g=await c.match(q,{ignoreSearch:q.mode==='navigate'});
      if(g)return g;
      throw err;
    }
  })());
});
