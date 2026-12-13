// Conservative structured announcement matching. Unstructured pages require a provider adapter.
export function matchReleaseCandidate(candidate,results){
 if(!candidate||candidate.region!=='US'||candidate.access!=='subscription'||!['movie','tv'].includes(candidate.media_type)||!/^\d{4}-\d{2}-\d{2}$/.test(candidate.release_date)||!Number.isInteger(candidate.year)||typeof candidate.title!=='string')return {status:'review',reason:'incomplete announcement'};
 const normalize=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const matches=(Array.isArray(results)?results:[]).filter(x=>Number.isInteger(x.id)&&x.id>0&&normalize(x.title||x.name)===normalize(candidate.title)&&Number(String(x.release_date||x.first_air_date||'').slice(0,4))===candidate.year&&(!x.media_type||x.media_type===candidate.media_type));
 if(matches.length!==1)return {status:'review',reason:matches.length?'ambiguous title':'no exact title and year match'};
 return {status:'matched',tmdb_id:matches[0].id,candidate};
}
