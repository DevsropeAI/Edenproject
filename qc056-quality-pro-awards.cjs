const fs=require('fs');
const assert=require('node:assert/strict');
const staged=new Map();

function edit(file,fn){
  const original=fs.readFileSync(file,'utf8');
  const next=fn(original.replace(/\r\n/g,'\n'));
  staged.set(file,original.includes('\r\n')
    ?next.replace(/\n/g,'\r\n'):next);
}

function replace(s,a,b){
  assert.equal(s.split(a).length,2,'Anchor mismatch: '+a);
  return s.replace(a,b);
}

edit('backend/migrations/startup.mjs',s=>{
  s=replace(s,
    "import {runContractorResourcesMigration,version as contractorResourcesVersion} from './contractor-resources.mjs';",
    "import {runContractorResourcesMigration,version as contractorResourcesVersion} from './contractor-resources.mjs';\nimport {runContractorAwardsMigration,version as contractorAwardsVersion} from './contractor-awards.mjs';");
  return replace(s,
    '  {version:contractorResourcesVersion,run:runContractorResourcesMigration},',
    '  {version:contractorResourcesVersion,run:runContractorResourcesMigration},\n  {version:contractorAwardsVersion,run:runContractorAwardsMigration},');
});

edit('backend/contractor-showcase.mjs',s=>{
  s=replace(s,
    "  credentials:{\n    table:'contractor_showcase_credentials'",
    "  awards:{\n    table:'contractor_showcase_awards',max:200,label:'award',\n    select:'id,name,sort_order AS sortOrder',\n    validate:body=>({name:text(body?.name,'award name',180)}),\n    media:['award_image']\n  },\n  credentials:{\n    table:'contractor_showcase_credentials'");
  s=replace(s,
    "  credential_badge:{entity:'credentials',single:true,kind:'image'},",
    "  credential_badge:{entity:'credentials',single:true,kind:'image'},\n  award_image:{entity:'awards',single:true,kind:'image'},");
  s=replace(s,
    '      credentials:lists.credentials.map(item=>({',
    "      awards:(lists.awards??[]).map(item=>({\n        id:item.id,name:item.name,image:one('award_image',item.id)\n      })),\n      credentials:lists.credentials.map(item=>({");
  return s;
});

edit('backend/contractor-showcase-routes.mjs',s=>{
  return replace(s,
    'profile|business|projects|videos|credentials|ideabooks|list-categories|services|areas|reviews|summary',
    'profile|business|projects|videos|credentials|awards|ideabooks|list-categories|services|areas|reviews|summary');
});

edit('admin/app/showcase-actions.js',s=>{
  return replace(s,
    "const entityKinds=['projects','videos','credentials','ideabooks','list-categories'];",
    "const entityKinds=['projects','videos','credentials','awards','ideabooks','list-categories'];");
});

edit('admin/app/contractors/[id]/showcase-editor.js',s=>{
  s=replace(s,
    "  ['credentials','Credentials'],",
    "  ['credentials','Credentials'],\n  ['awards','Quality Pro Awards'],");
  s=replace(s,
    "  credentials:{\n    singular:'credential',",
    "  awards:{\n    singular:'award',\n    intro:'Manage official Quality Pro Awards displayed on the public contractor profile.',\n    fields:[['name','Award name','text',180,true]],\n    media:[['award_image','Award image','image',true]],\n    title:item=>item.name,\n    thumb:['award_image']\n  },\n  credentials:{\n    singular:'credential',");
  return replace(s,
    "intro:'Licences, certifications, memberships and awards.',",
    "intro:'Licences, certifications and professional memberships.',");
});

for(const [file,content] of staged){
  fs.writeFileSync(file,content,'utf8');
  console.log('Updated '+file);
}
console.log('QC-056 awards integration complete.');