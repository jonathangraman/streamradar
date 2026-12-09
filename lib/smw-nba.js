// Parses schedule markup supplied by an authorized source. No network requests.
export function parseSmwNba(html){
 const decode=s=>s.replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&#39;|&apos;/g,"'").replace(/&nbsp;/g,' ').trim();
 const results=[];
 for(const card of html.split(/<div class="smw-cards-daycard-item(?: [^"]*)?">/).slice(1)){
  const body=card.split('<div class="smw-cards-datehead')[0];
  const time=body.match(/data-timestamp="([^"]+)"/)?.[1];
  const teams=[...body.matchAll(/<div class="smw-cards-team-(away|home)"[^>]*>[\s\S]*?<span class="smw-cards-team-nick"[^>]*>([^<]+)<\/span>/g)];
  if(!time||!Number.isFinite(Date.parse(time))||teams.length!==2)continue;
  const home=teams.find(t=>t[1]==='home'),away=teams.find(t=>t[1]==='away');
  if(!home||!away)continue;
  const broadcasts=[];
  for(const m of body.matchAll(/<span class="smw-cards-net-item(?: [^"]*)?"><span class="smwcards-net-pill[^"]*"[^>]*>([\s\S]*?)<\/span><\/span>/g)){
   const scope=m[1].includes('home-box')?'home':m[1].includes('away-box')?'away':'national';
   const label=decode(m[1].replace(/<span class="(?:home|away)-box">[HA]<\/span>/g,''));
   if(label&&!/^(TBD|TBA)$/i.test(label))broadcasts.push({scope,network:label});
  }
  if(broadcasts.length)results.push({start:new Date(time).toISOString(),home:decode(home[2]),away:decode(away[2]),broadcasts});
 }
 return results;
}
