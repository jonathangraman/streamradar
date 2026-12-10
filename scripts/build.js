import {build} from 'esbuild';
import {mkdir,copyFile,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
let commit=process.env.VERCEL_GIT_COMMIT_SHA||process.env.GITHUB_SHA||'';
if(!/^[a-f0-9]{40}$/i.test(commit)){try{commit=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();}catch{commit='unknown';}}
if(!/^[a-f0-9]{40}$/i.test(commit))commit='unknown';
await build({stdin:{contents:"export {createClient} from '@supabase/supabase-js';",resolveDir:process.cwd()},bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true,outfile:'vendor/supabase.js',legalComments:'eof'});
await mkdir('public/vendor',{recursive:true});
for(const file of ['index.html','styles.css','app.js','sports.js','mlb-market.js','personalization.js','home-dashboard.js','preference-sync.js','sports-schedule.json','core.js','accounts.js','auth-client.js','library-sync.js','library-store.js','release-plan.js','legacy-config.js','manifest.json','sw.js','icon-192.png','icon-512.png','vendor/supabase.js'])await copyFile(file,'public/'+file);

await writeFile('public/version.json',JSON.stringify({commit:commit.toLowerCase(),builtAt:new Date().toISOString()},null,2)+'\n');
