import {randomUUID} from 'node:crypto';
import {canonicalServices,projectServiceTitles,serviceKey} from '../shared/service-taxonomy.mjs';
// Caller owns the transaction. Additive: never delete assignments, lists or media.
export async function syncProjectServices(run,contractorId,{apply=true}={}){
  const catalogue=canonicalServices(await run('SELECT id,title FROM services WHERE active=1'));
  const projects=await run('SELECT id,name,tags FROM contractor_showcase_projects WHERE contractor_id=?',contractorId);
  const profiles=await run('SELECT slug FROM contractor_public_profiles WHERE contractor_id=?',contractorId);
  const slug=profiles[0]?.slug;
  const context={supplier:slug==='quality-material',junk:slug==='qualityjunkdisposal'};
  const lists=await run('SELECT id,name,project_ids AS projectIds FROM contractor_list_categories WHERE contractor_id=?',contractorId);
  const assignments=new Set((await run('SELECT service_id FROM contractor_services WHERE user_id=?',contractorId)).map(s=>s.service_id));
  const groups=new Map(),unmapped=[];
  for(const project of projects){
    const tags=typeof project.tags==='string'?JSON.parse(project.tags):project.tags??[];
    const keys=new Set([...projectServiceTitles(project,context),...tags].map(serviceKey));
    const matches=catalogue.filter(s=>keys.has(serviceKey(s.title)));
    if(!matches.length)unmapped.push({id:project.id,name:project.name,reason:'Confirm service scope or add a missing catalogue service in Admin.'});
    for(const service of matches){const group=groups.get(service.id)??{service,projectIds:[]};group.projectIds.push(project.id);groups.set(service.id,group);}
  }
  const changes=[];
  for(const {service,projectIds} of groups.values()){
    const list=lists.find(l=>serviceKey(l.name)===serviceKey(service.title));
    const old=list?(typeof list.projectIds==='string'?JSON.parse(list.projectIds):list.projectIds??[]):[];
    const merged=[...new Set([...old,...projectIds])];
    const assign=!assignments.has(service.id),added=merged.length-old.length;
    if(apply){
      if(assign)await run('INSERT IGNORE INTO contractor_services (user_id,service_id) VALUES (?,?)',contractorId,service.id);
      if(list&&added)await run('UPDATE contractor_list_categories SET project_ids=? WHERE contractor_id=? AND id=?',JSON.stringify(merged),contractorId,list.id);
      if(!list)await run('INSERT INTO contractor_list_categories (id,contractor_id,name,project_ids,featured_keys) VALUES (?,?,?,?,?)',randomUUID(),contractorId,service.title,JSON.stringify(merged),'[]');
    }
    if(assign||added||!list)changes.push({service:service.title,assign,createList:!list,projectsAdded:added});
  }
  return {changes,unmapped};
}
