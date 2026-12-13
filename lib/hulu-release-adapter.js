const months='January February March April May June July August September October November December'.split(' ');
const clean=s=>s.replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&#39;|&apos;/g,"'").replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim();
export function extractHuluSchedule(html,url){
 const heading=[...html.matchAll(/<h[12]\b[^>]*>([\s\S]*?)<\/h[12]>/gi)].map(m=>clean(m[1])).find(s=>months.some(m=>new RegExp('^'+m+' 20\\d{2}$').test(s)));
 if(!heading)return [];
 const [month,year]=heading.split(' '),out=[];
 for(const row of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
  const cells=[...row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(m=>clean(m[1]));
  if(cells.length!==4||cells[3]!=='Added'||!['','Hulu Original'].includes(cells[2]))continue;
  const d=new RegExp('^'+month+' (\\d{1,2})$').exec(cells[0]);if(!d||+d[1]<1||+d[1]>31)continue;
  const date=year+'-'+String(months.indexOf(month)+1).padStart(2,'0')+'-'+d[1].padStart(2,'0');
  if(new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date)continue;
  const movie=/^(.*?)\s+\((\d{4})\)$/.exec(cells[1]),tv=/^(.*?):\s*(?:Complete )?Season (\d+)$/.exec(cells[1]);
  if(!movie&&!tv){out.push({title:cells[1],year:null,media_type:null,season:0,release_date:date,region:'US',service:'hulu',source_url:url,access:'subscription',status:'review'});continue;}
  out.push({title:(movie||tv)[1],year:movie?+movie[2]:null,media_type:movie?'movie':'tv',season:tv?+tv[2]:0,release_date:date,region:'US',service:'hulu',source_url:url,access:'subscription',status:'review'});
 }
 return out;
}
