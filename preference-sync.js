import {normalizePersonal,readPersonal} from './personalization.js';
import {normalizeDashboard} from './home-dashboard.js';
import {pickGenres,serviceDefinitions} from './core.js';
import {withSyncLock} from './library-store.js';
const browserKey='sr_preferences_v1',dashboardKey='sr_dashboard_v1';
const read=(storage,key,fallback)=>{try{return JSON.parse(storage.getItem(key)||'null')??fallback;}catch{return fallback;}};
export function normalizePreferences(value={}){
 const b=value?.browse||{},year=String(b.year||'all');
 return {personal:normalizePersonal(value?.personal),dashboard:normalizeDashboard(value?.dashboard),browse:{hideWatched:b.hideWatched!==false,hideKids:b.hideKids===true,catalogScope:b.catalogScope==='catalog'?'catalog':'originals',reality:'exclude',media:['movie','tv','all'].includes(b.media)?b.media:'all',genre:pickGenres.some(g=>g.id===b.genre)?b.genre:'all',year:/^\d{4}$/.test(year)&&Number(year)>=1900&&Number(year)<=new Date().getFullYear()?year:'all',services:Array.isArray(b.services)?[...new Set(b.services.filter(id=>serviceDefinitions.some(s=>s.id===id&&!['all','theaters'].includes(id))))]:[]}};
}
export function readGuestPreferences(storage){return normalizePreferences({personal:readPersonal(storage),browse:read(storage,browserKey,{}),dashboard:read(storage,dashboardKey,undefined)});}
export function writeGuestPreferences(storage,value){const v=normalizePreferences(value);storage.setItem(browserKey,JSON.stringify(v.browse));storage.setItem(dashboardKey,JSON.stringify(v.dashboard));return v;}
export class PreferenceSync {
 constructor({client,storage,onChange,onStatus=()=>{}}){Object.assign(this,{client,storage,onChange,onStatus});this.user=null;this.epoch=0;this.running=null;this.value=readGuestPreferences(storage);}
 key(user=this.user){return 'sr_account_preferences_v1_'+user.id;}
 cache(user=this.user){return user?read(this.storage,this.key(user),null):null;}
 async select(user){
  this.epoch++;this.user=user;this.running=null;
  const cached=this.cache(user);
  this.value=cached?normalizePreferences(cached.value):readGuestPreferences(this.storage);
  this.onChange(this.value,!!user);
  if(user)await this.refresh();else this.onStatus('Saved on this device');
 }
 save(value){
  const next=normalizePreferences(value);if(!this.user){this.value=writeGuestPreferences(this.storage,next);return;}
  const rev=globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random();
  this.storage.setItem(this.key(),JSON.stringify({value:next,pending:true,rev}));
  this.value=next;this.onStatus('Saved on this device · syncing');void this.refresh();
 }
 refresh(){
  if(!this.user)return Promise.resolve();if(this.running)return this.running;
  const user=this.user,epoch=this.epoch,active=()=>this.epoch===epoch&&this.user?.id===user.id;
  const run=withSyncLock('preferences:'+user.id,async()=>{
   for(let attempt=0;attempt<4&&active();attempt++){
    const queued=this.cache(user);
    if(queued?.pending){
     const value=normalizePreferences(queued.value);
     const {error}=await this.client.from('account_preferences').upsert({user_id:user.id,services:value.personal.services,personalization:value,updated_at:new Date().toISOString()},{onConflict:'user_id'});
     if(!active())return;if(error)throw error;
     if(this.cache(user)?.rev!==queued.rev)continue;
     this.storage.setItem(this.key(user),JSON.stringify({value,pending:false,rev:queued.rev}));
     if(JSON.stringify(value)!==JSON.stringify(this.value)){this.value=value;this.onChange(value,true);}
     this.onStatus('Preferences synced');return;
    }
    const {data,error}=await this.client.from('account_preferences').select('services,personalization').eq('user_id',user.id).maybeSingle();
    if(!active())return;if(error)throw error;
    if(this.cache(user)?.pending)continue;
    // Never upload browser-local settings automatically on sign in.
    const fallback=queued?.value||this.value;
    const value=normalizePreferences(data?.personalization|| (data?.services?.length?{...fallback,personal:{...fallback.personal,services:data.services}}:fallback));
    this.storage.setItem(this.key(user),JSON.stringify({value,pending:false}));
    if(JSON.stringify(value)!==JSON.stringify(this.value)){this.value=value;this.onChange(value,true);}
    this.onStatus(data?.personalization?'Preferences synced':'Save settings to sync across devices');return;
   }
  }).catch(()=>{if(active())this.onStatus('Preference sync unavailable · device changes retained');}).finally(()=>{if(active())this.running=null;});
  this.running=run;return run;
 }
}
