// Run from qualitycopilotwebsite on the VPS. Preserve all API URLs and secrets.
import {readFile,writeFile} from 'node:fs/promises';
const settings={SITE_URL:'https://qualitymaterials.ca',SEARCH_INDEXING_ENABLED:'true',SITEMAP_ENABLED:'true'};
for(const file of ['.env','.env.local','.env.production','.env.production.local']){
  let text;
  try{text=await readFile(file,'utf8');}catch(e){if(e.code!=='ENOENT')throw e;if(file!=='.env.production')continue;text='';}
  for(const [key,value] of Object.entries(settings)){
    const pattern=new RegExp('^\\s*(?:export\\s+)?'+key+'\\s*=.*$','gm');
    if(pattern.test(text))text=text.replace(pattern,key+'='+value);
    else text+=(text.endsWith('\n')||!text?'':'\n')+key+'='+value+'\n';
  }
  await writeFile(file,text,{mode:0o600});
  console.log(file+': public website origin, indexing and sitemap enabled.');
}
console.log('Now rebuild and restart qc-website. Explicit PM2 environment overrides must also use true.');
