// Offline draft only. Reads the collected public snapshot; never writes to CRM.
import {readFile,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
const folder=resolve('recovery/service-organization');
const data=JSON.parse(await readFile(join(folder,'current-public-data.json'),'utf8'));
const normalize=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const rules=[
  [/\bsnow\b/i,'Snow Removal',['snow removal','snow clearing']],
  [/\b(kitchen|bathroom|shower)\b/i,'Kitchen & Bath Remodelers',['kitchen and bathroom remodeling']],
  [/kitchen.*design|bathroom.*design/i,'Kitchen & Bath Designers',['kitchen and bathroom design']],
  [/\bcabinet/i,'Cabinets & Cabinetry',['custom cabinetry','cabinet installation']],
  [/countertop/i,'Countertop',['countertop installation']],
  [/\bflooring\b/i,'Flooring Contractors',['flooring installation']],
  [/staircase/i,'Staircases & Railings',['staircase renovation']],
  [/\b(tile|shower)\b/i,'Tile & Stone',['tile installation']],
  [/complete home|basement finishing|living room renovation|home office renovation|project management|home additions|home extenstions/i,'General Contractors',['home renovation']],
  [/new home construction|custom homes|home additions|home extenstions/i,'Home Builders',['home construction']],
  [/backyard landscaping|garden landscaping/i,'Landscape Contractors',['landscaping']],
  [/\b3d\b.*(landscap|garden|pool)/i,'Landscape Architects & Landscape Designers',['landscape design']],
  [/hedge|bush trimming|lawn|sod/i,'Gardeners, Lawn Care & Sprinklers',['lawn and garden services']],
  [/driveway|walkway/i,'Driveways & Paving',['driveway and walkway paving']],
  [/interlock|paver|flagstone|natural stone|retaining wall|concrete|walkway|stone steps/i,'Stone, Pavers & Concrete',['hardscaping','stone and paving']],
  [/\b(patio|deck|gazebo)\b|outdoor living/i,'Decks, Patios & Outdoor Enclosures',['outdoor living','patio and deck construction']],
  [/fences/i,'Fencing & Gate Sales & Construction',['fence construction']],
  [/fireplace|fireplaces|firepits|fire pits/i,'Fireplace Sales & Installation',['fireplace installation']],
];
const servicesByTitle=new Map(data.services.map(s=>[s.title,s]));
const projects=[];
for(const profile of data.profiles){
  const supplier=profile.slug==='quality-material';
  for(const project of profile.projects){
    let titles=[],tags=[project.name.toLowerCase()],notes=[];
    if(supplier){titles=['Building Supplies','Garden & Landscape Supplies'];notes.push('Material/product portfolio: do not advertise installation services without confirmation.');}
    else if(profile.slug==='qualityjunkdisposal'){titles=['Junk Removal'];tags.push('junk removal',project.name.toLowerCase().replace(/cleanout/gi,'clean out'));}
    else if(/insulation/i.test(project.name)){notes.push('No insulation service exists in the current catalogue. Review a new Insulation Contractors service; do not map to Window Sales & Installation.');}
    else if(/basement leaking/i.test(project.name)){notes.push('Confirm basement waterproofing/remediation scope before assigning a service.');tags.push('basement leak repair');}
    else{
      for(const [test,title,extra] of rules)if(test.test(project.name)){titles.push(title);tags.push(...extra);}
      for(const service of data.services)if((project.tags??[]).some(tag=>normalize(tag)===normalize(service.title)))titles.push(service.title);
    }
    titles=[...new Set(titles)];
    const candidates=titles.map(title=>servicesByTitle.get(title)).filter(Boolean).map(s=>({id:s.id,title:s.title,alreadyAssigned:profile.serviceIds.includes(s.id)}));
    if(!candidates.length&&!notes.length)notes.push('Manual service-scope review required; title alone is insufficient.');
    const existing=project.tags??[],seen=new Set(existing.map(normalize));
    const additions=[];
    for(const tag of tags){if(tag.length>40||seen.has(normalize(tag)))continue;seen.add(normalize(tag));additions.push(tag);}
    const available=Math.max(0,25-existing.length);
    if(additions.length>available)notes.push('Existing tags preserved; remaining suggested tags exceed the 25-tag total.');
    projects.push({contractor:profile.businessName,slug:profile.slug,projectId:project.id,originalName:project.name,originalTags:existing,suggestedAdditionalTags:additions.slice(0,available),suggestedServices:candidates,reviewRequired:true,notes,originalProjectUrl:`https://qualitymaterials.ca/${profile.slug}/projects/${project.id}`});
  }
}
const plan={status:'DRAFT_NOT_APPLIED',source:'Current public project names, existing tags and catalogue; images not analysed.',noPaidApiUsed:true,contractors:data.profiles.length,projectCount:projects.length,projects};
await writeFile(join(folder,'service-mapping-draft.json'),JSON.stringify(plan,null,2));
const csv=value=>'"'+String(value??'').replace(/"/g,'""')+'"';
const rows=[['Contractor','Project ID','Existing project name','Suggested services','Additional services to review','Additional tags','Review notes'],...projects.map(p=>[p.contractor,p.projectId,p.originalName,p.suggestedServices.map(s=>s.title).join(' | '),p.suggestedServices.filter(s=>!s.alreadyAssigned).map(s=>s.title).join(' | '),p.suggestedAdditionalTags.join(' | '),p.notes.join(' ')])];
await writeFile(join(folder,'service-mapping-review.csv'),'\ufeff'+rows.map(row=>row.map(csv).join(',')).join('\r\n'));
await writeFile(join(folder,'README.txt'),`OFFLINE SERVICE ORGANIZATION — DRAFT ONLY\n${data.profiles.length} published contractors, ${projects.length} projects, ${data.services.length} current catalogue services.\n\nOpen service-mapping-review.csv in Excel or give service-mapping-draft.json to Codex. No live CRM changes have been made. This package is NOT a project-photo ZIP to import.\n\nPreserve contractor IDs, project IDs, original names, photos, videos and existing tags. Preview candidate service additions and new tags; approve them before applying. Never replace the existing assigned-services array: union approved additions with its latest live value. Do not merge/delete projects because their names repeat. Enforce 25 tags per project while preserving existing tags. Do not add invented locations, ratings, qualifications or availability. Website indexing remains OFF.\n\nThis draft uses project titles and existing metadata; it does not verify photo content or professional service availability. Quality Material is treated as a supplier, not automatically an installer. Uncertain basement leak/insulation items are flagged for review.\n\nUnpublished profiles are not in this public snapshot. To include them, provide only contractor/project IDs, names, tags, assigned services and confirmed service areas from Admin; no customer records, credentials or complete SQL dump are needed.\n`);
console.log(JSON.stringify({draftProjects:projects.length,contractors:data.profiles.length,files:['service-mapping-review.csv','service-mapping-draft.json','README.txt']},null,2));
