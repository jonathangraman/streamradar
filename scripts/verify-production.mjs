// Public read-only smoke check. Fails rather than treating a previous release as current.
const origin='https://streamradarjg.vercel.app';
const expected=process.env.GITHUB_SHA;
if(!/^[a-f0-9]{40}$/i.test(expected||''))throw Error('Missing expected Git commit');
async function read(path){
 const res=await fetch(origin+path,{cache:'no-store',signal:AbortSignal.timeout(10000),headers:{'Cache-Control':'no-cache'}});
 if(!res.ok)throw Error(path+' returned HTTP '+res.status);
 return res;
}
let version;
for(let attempt=1;attempt<=24;attempt++){
 try{
  const data=await (await read('/version.json?check='+Date.now())).json();
  if(data.commit===expected.toLowerCase()){version=data;break;}
  console.log('Production has not reached expected commit',attempt,data.commit||'unknown');
 }catch(e){console.log('Version check',attempt,e.message);}
 if(attempt<24)await new Promise(r=>setTimeout(r,10000));
}
if(!version)throw Error('Production deployment missing or version mismatch: '+expected);
const [home,manifest,trending,sports]=await Promise.all([
 read('/').then(r=>r.text()),read('/manifest.json').then(r=>r.json()),
 read('/api/tmdb?path=%2Ftrending%2Ftv%2Fday&page=1').then(r=>r.json()),
 read('/api/sports').then(r=>r.json())
]);
if(!home.includes('id="home-dashboard"')||!home.includes('id="v-browse"')||!home.includes('trend-day')||!manifest.name||!Array.isArray(trending.results)||!Array.isArray(sports.events))throw Error('Production smoke check failed');
console.log('Verified live production release',version.commit,'built',version.builtAt,'sports rows',sports.events.length,'trending titles',trending.results.length);
