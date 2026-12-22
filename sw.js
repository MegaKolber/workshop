const key='workshop-v1.1.0';
const files=['./','./index.html','./app.js?v=1.1','./style.css?v=1.1','./app.webmanifest','./icon.svg'];
self.addEventListener('install',e=>e.waitUntil(caches.open(key).then(c=>c.addAll(files)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('workshop-')&&k!==key).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url);
 if(e.request.method!=='GET'||url.origin!==location.origin||!url.href.startsWith(self.registration.scope))return;
 e.respondWith(fetch(e.request).catch(async()=>await caches.match(e.request)||(e.request.mode==='navigate'?await caches.match('./'):undefined)||Response.error()));
});
