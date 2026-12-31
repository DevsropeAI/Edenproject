import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,join,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
export function mergeProjectTags(existing,proposed){
  if(!Array.isArray(existing)||existing.some(t=>typeof t!=='string'))throw Error('Existing tags require manual review.');
  const result=[...existing],seen=new Set(existing.map(t=>t.toLowerCase().replace(/\s+/g,' ').trim()));
  for(const value of proposed){const tag=String(value).trim().replace(/\s+/g,' ');if(!tag||tag.length>40||seen.has(tag.toLowerCase())||result.length>=25)continue;result.push(tag);seen.add(tag.toLowerCase());}
  return result;
}
export async function organizeServices({db,plan,apply=false,auditDir}){
  if(plan.status!=='DRAFT_NOT_APPLIED'||!Array.isArray(plan.projects)||plan.projects.length>5000)throw Error('Invalid organization plan.');
  if(new Set(plan.projects.map(p=>p.slug+':'+p.projectId)).size!==plan.projects.length)throw Error('Duplicate project in organization plan.');
  const c=await db.getConnection();
  try{
    await c.beginTransaction();
    const slugs=[...new Set(plan.projects.map(p=>p.slug))].sort(),snapshots=[],changes=[];
    const [catalogue]=await c.execute('SELECT id,title FROM services WHERE active=1',[]);
    const services=new Map(catalogue.map(s=>[s.id,s]));
    for(const slug of slugs){
      if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))throw Error('Invalid contractor slug.');
      const [[identity]]=await c.execute('SELECT contractor_id FROM contractor_public_profiles WHERE slug=?',[slug]);
      if(!identity)throw Error('Contractor unavailable: '+slug);
      const [[user]]=await c.execute('SELECT id,service FROM users WHERE id=? AND contractor=1 FOR UPDATE',[identity.contractor_id]);
      if(!user)throw Error('Contractor unavailable: '+slug);
      const [projects]=await c.execute('SELECT id,name,tags FROM contractor_showcase_projects WHERE contractor_id=? FOR UPDATE',[user.id]);
      const [assigned]=await c.execute('SELECT service_id FROM contractor_services WHERE user_id=?',[user.id]);
      const selected=new Set(assigned.map(s=>s.service_id));
      const primary=catalogue.find(s=>s.title.toLowerCase()===String(user.service??'').toLowerCase());if(primary)selected.add(primary.id);
      snapshots.push({contractorId:user.id,slug,primaryService:user.service,assigned,projects});
      for(const item of plan.projects.filter(p=>p.slug===slug)){
        const live=projects.find(p=>p.id===item.projectId);
        if(!live||live.name!==item.originalName){changes.push({slug,project:item.originalName,skipped:'Project missing or renamed since snapshot'});continue;}
        const candidates=(item.suggestedServices??[]).filter(s=>services.has(s.id));
        const original=typeof live.tags==='string'?JSON.parse(live.tags):live.tags??[];
        const tags=mergeProjectTags(original,[...candidates.map(s=>services.get(s.id).title),...(item.suggestedAdditionalTags??[])]);
        const addedServices=candidates.filter(s=>!selected.has(s.id));
        for(const s of addedServices){selected.add(s.id);if(apply)await c.execute('INSERT INTO contractor_services (user_id,service_id) VALUES (?,?)',[user.id,s.id]);}
        if(apply&&tags.length!==original.length)await c.execute('UPDATE contractor_showcase_projects SET tags=? WHERE contractor_id=? AND id=?',[JSON.stringify(tags),user.id,live.id]);
        changes.push({slug,project:live.name,addedTags:tags.slice(original.length),addedServices:addedServices.map(s=>services.get(s.id).title),notes:item.notes??[]});
      }
    }
    const summary={mode:apply?'apply':'preview',projects:changes.length,serviceAssignmentsToAdd:changes.reduce((n,r)=>n+(r.addedServices?.length??0),0),tagsToAdd:changes.reduce((n,r)=>n+(r.addedTags?.length??0),0),changes};
    if(apply){await mkdir(auditDir,{recursive:true,mode:0o700});const stamp=Date.now();await writeFile(join(auditDir,'before-'+stamp+'.json'),JSON.stringify(snapshots,null,2),{flag:'wx',mode:0o600});await writeFile(join(auditDir,'changes-'+stamp+'.json'),JSON.stringify(summary,null,2),{flag:'wx',mode:0o600});await c.commit();}else await c.rollback();
    return summary;
  }catch(e){await c.rollback();throw e;}finally{c.release();}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const projectRoot=process.cwd(),packageDir=dirname(fileURLToPath(import.meta.url));
  try{process.loadEnvFile(join(projectRoot,'backend','.env'));}catch(e){if(e.code!=='ENOENT')throw e;}
  const main=async()=>{const {openDatabase}=await import(pathToFileURL(join(projectRoot,'backend','db.mjs')).href);const db=await openDatabase(process.env.EDEN_MYSQL_URL,{initialize:false});try{const file=process.argv.find(a=>a.startsWith('--plan='))?.slice(7)||join(packageDir,'service-mapping-draft.json');const result=await organizeServices({db,plan:JSON.parse(await readFile(resolve(file),'utf8')),apply:process.argv.includes('--apply'),auditDir:join(projectRoot,'backend','private-backups','service-organization')});console.log(JSON.stringify(result,null,2));}finally{await db.end();}};
  main().catch(e=>{console.error(e.message);process.exitCode=1;});
}
