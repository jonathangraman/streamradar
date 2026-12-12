const CACHE='streamradar-shell-build-dev';
const SHELL=['/','/index.html','/styles.css','/app.js','/sports.js','/mlb-market.js','/personalization.js','/home-dashboard.js','/preference-sync.js','/core.js','/legacy-config.js','/accounts.js','/auth-client.js','/library-sync.js','/library-store.js','/release-plan.js','/vendor/supabase.js','/manifest.json'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL.map(path=>new Request(path,{cache:'reload'}))))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('streamradar-')&&k!==CACHE).map(k=>caches.delete(k))))));
self.addEventListener('message',event=>{if(event.data?.type==='ACTIVATE_UPDATE')event.waitUntil(self.skipWaiting());});
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/')||(!SHELL.includes(url.pathname)&&event.request.mode!=='navigate'))return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    // Only versioned production shell assets are cache-first. Navigations stay network-first.
    if(CACHE!=='streamradar-shell-build-dev'){
      const cached=await cache.match(event.request.mode==='navigate'?'/':url.pathname);if(cached)return cached;
    }
    try{
      const response=await fetch(event.request);
      if(!response.ok)throw new Error('Shell unavailable');
      try{await cache.put(event.request.mode==='navigate'?'/':url.pathname,response.clone());}catch{/* Storage pressure must not discard a working online response. */}return response;
    }catch{
      return await cache.match(event.request.mode==='navigate'?'/':url.pathname)||new Response('StreamRadar is offline. Reconnect to load the app.',{status:503,headers:{'Content-Type':'text/plain'}});
    }
  })());
});
