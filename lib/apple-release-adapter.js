export function extractApplePremieres(html,url){
 const text=String(html).replace(/<[^>]+>/g,' ').replace(/&ldquo;|&#8220;/g,'“').replace(/&rdquo;|&#8221;/g,'”').replace(/\s+/g,' ');
 const out=[];
 for(const m of text.matchAll(/“([^”]{1,150})”\s+premieres\s+(?:globally\s+)?(?:on Apple TV\s+)?(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)?\s*,?\s*(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),\s*(20\d{2})\s+on Apple TV/gi)){
 const date=new Date(m[2]+' '+m[3]+', '+m[4]+' UTC');if(!Number.isFinite(+date)||date.getUTCDate()!==+m[3])continue;
 out.push({title:m[1],release_date:date.toISOString().slice(0,10),service:'apple',source_url:url,region:'US',access:'subscription',status:'review',media_type:null,year:null});
 }
 return out;
}
