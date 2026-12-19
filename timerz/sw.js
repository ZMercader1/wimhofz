// Timerz funciona sin conexión. Primero la red (última versión); si falla o tarda, lo guardado.
const V='timerz-1',F=['./','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png'];
addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(F)));skipWaiting()});
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('timerz-')&&x!==V).map(x=>caches.delete(x)))).then(()=>clients.claim())));
addEventListener('fetch',e=>{const q=e.request;if(q.method!=='GET'||new URL(q.url).origin!==location.origin)return;
 e.respondWith(caches.open(V).then(async c=>{const k=q.mode==='navigate'?'./':q,h=await c.match(k),n=fetch(q,{cache:'no-cache'}).then(r=>{if(r.ok)e.waitUntil(c.put(k,r.clone()));return r});
  if(!h)return n;n.catch(()=>{});return Promise.race([n.catch(()=>h),new Promise(s=>setTimeout(()=>s(h),2500))])}))});
