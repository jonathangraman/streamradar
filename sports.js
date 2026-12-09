import {escapeHTML as esc} from './core.js';
export const leagues=['NFL','NBA','WNBA','MLB','NHL','College football','College basketball','Soccer','UFC','Formula 1','NASCAR','WWE','Golf','Tennis'];
export const providers={netflix:'Netflix',prime:'Prime Video',peacock:'Peacock',paramount:'Paramount+',apple:'Apple TV',max:'HBO Max',disney:'Disney/Hulu',espn:'ESPN',youtube:'YouTube',fox:'FOX One',nflplus:'NFL+',sundayticket:'NFL Sunday Ticket'};
export function selectSports(events,{league='all',provider='all',now=Date.now()}={}){
 return events.filter(e=>e&&typeof e.title==='string'&&leagues.includes(e.league)&&(Object.hasOwn(providers,e.provider)||e.provider==='unknown')&&e.region==='US'&&typeof e.source==='string'&&e.source.startsWith('https://')&&Number.isFinite(Date.parse(e.start))&&(e.league==='NFL'||Date.parse(e.start)>=now)&&(league==='all'||e.league===league)&&(provider==='all'||e.provider===provider)).sort((a,b)=>Date.parse(a.start)-Date.parse(b.start));
}
let cached, pending;
async function schedule(){
 if(cached&&Date.now()-cached.time<300000)return cached.events;
 if(!pending)pending=fetch('/api/sports').then(r=>{if(!r.ok)throw Error('Schedule unavailable');return r.json();}).then(data=>{if(!Array.isArray(data.events))throw Error('Invalid schedule');cached={time:Date.now(),events:data.events};return data.events;}).finally(()=>pending=null);
 return pending;
}
export async function renderSports(target,provider='all'){
 const token=String(Number(target.dataset.sportsRun||0)+1);target.dataset.sportsRun=token;
 target.innerHTML='<div class="sports-panel"><div class="filter-row"><label>League<select data-sport-league><option value="all">All leagues</option>'+leagues.map(l=>'<option>'+esc(l)+'</option>').join('')+'</select></label><label>Service<select data-sport-provider><option value="all">All services</option>'+Object.entries(providers).map(([id,name])=>'<option value="'+id+'">'+esc(name)+'</option>').join('')+'</select></label></div><div data-sport-results role="status">Loading sports…</div></div>';
 const league=target.querySelector('[data-sport-league]'),svc=target.querySelector('[data-sport-provider]'),out=target.querySelector('[data-sport-results]');svc.value=Object.hasOwn(providers,provider)?provider:'all';
 try{const events=await schedule();if(target.dataset.sportsRun!==token)return;
 const dialog=document.createElement('dialog');dialog.className='sports-detail-dialog';dialog.setAttribute('aria-label','Game details');target.querySelector('.sports-panel').append(dialog);
 const date=e=>new Date(e.start).toLocaleString(undefined,{weekday:'long',month:'long',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
 const details=e=>{const matches=events.filter(x=>x.id===e.id);dialog.innerHTML='<div class="sports-detail-head"><strong>'+esc(e.league)+'</strong><button type="button" data-close-sports aria-label="Close">×</button></div><h2>'+esc(e.title)+'</h2><p>'+esc(date(e))+'</p><h3>Where to watch</h3>'+matches.map(x=>'<div class="sports-detail-provider"><strong>'+esc((x.network&&x.network!==providers[x.provider]?x.network+' / ':'')+(providers[x.provider]||'Streaming TBD'))+'</strong>'+(x.availability?'<small>'+esc(x.availability)+'</small>':'')+'</div>').join('');dialog.querySelector('[data-close-sports]').onclick=()=>dialog.close();dialog.showModal();};
 dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
 out.addEventListener('click',e=>{const button=e.target.closest('[data-game-details]');if(button){const game=events.find(x=>x.id===button.dataset.gameDetails);if(game)details(game);}});
 const render=()=>{const rows=selectSports(events,{league:league.value,provider:svc.value});out.innerHTML=rows.map(e=>'<article class="sports-card"><small>'+esc(e.league)+' · '+esc(new Date(e.start).toLocaleString(undefined,{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}))+'</small><strong>'+esc(e.title)+'</strong><span>'+esc((e.network&&e.network!==providers[e.provider]?e.network+' / ':'')+(providers[e.provider]||'Streaming TBD')+(e.availability?' · '+e.availability:''))+'</span><button type="button" data-game-details="'+esc(e.id)+'">Game details</button></article>').join('')||'<p>No upcoming games found.</p>';};
 league.addEventListener('change',render);svc.addEventListener('change',render);render();
 }catch{out.textContent='Sports schedule unavailable.';}
}
