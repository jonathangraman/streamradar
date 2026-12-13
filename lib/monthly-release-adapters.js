const months='January February March April May June July August September October November December'.split(' ');
export const monthlyProviders=['netflix','prime','max','disney','peacock','paramount'];
const clean=s=>s.replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&nbsp;/g,' ').replace(/&#39;|&apos;/g,"'").replace(/\s+/g,' ').trim();
export function extractMonthlySchedule(html,service,url){
 if(!monthlyProviders.includes(service))return [];
 const heading=clean(String(html).match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]||'');
 const monthYear=new RegExp('('+months.join('|')+')\\s+(20\\d{2})','i').exec(heading);
 if(!monthYear)return [];
 const year=+monthYear[2],month=months.findIndex(x=>x.toLowerCase()===monthYear[1].toLowerCase());
 let date=null,media=null;const out=[];
 for(const m of String(html).matchAll(/<(h[2-5]|li|p)\b[^>]*>([\s\S]*?)<\/\1>/gi)){
  const tag=m[1].toLowerCase(),line=clean(m[2]);if(!line)continue;
  if(tag.startsWith('h')){
   const d=/^(?:(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),?\s+)?([A-Za-z]+)\.?\s+(\d{1,2})$/i.exec(line);
   if(d){const n=months.findIndex(x=>x.toLowerCase().startsWith(d[1].toLowerCase()));const dt=new Date(Date.UTC(year,n,+d[2]));date=n===month&&dt.getUTCDate()===+d[2]?dt.toISOString().slice(0,10):null;media=null;continue;}
   if(/^(movies|films)$/i.test(line)){media='movie';continue;}
   if(/^(shows|series|tv shows)$/i.test(line)){media='tv';continue;}
   date=null;media=null;continue;
  }
  if(!date||tag!=='li'||line.length>180||/\b(rent|purchase|sports|live event|leaving|add.on)\b/i.test(line))continue;
  const film=/^(.*?)\s+\((\d{4})\)$/.exec(line),season=/^(.*?)[,:]?\s+Season\s+(\d+)\b/i.exec(line);
  const title=(film||season)?.[1]||line.replace(/\s*\|.*$/,'').replace(/\*+$/,'').trim();
  if(!title)continue;
  out.push({title,year:film?+film[2]:null,media_type:film?'movie':season?'tv':media,season:season?+season[2]:0,release_date:date,service,source_url:url,region:null,access:null,status:'review',reason:'Monthly schedule candidate; verify US subscription and tier'});
 }
 return out;
}
