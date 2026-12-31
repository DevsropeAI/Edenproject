import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createSiteAssets} from './site-assets.mjs';
import {createApi} from './server.mjs';
import {mergeProjectTags,organizeServices} from './scripts/apply-service-organization.mjs';
test('flyers stay draft until published; hide preserves files and rejects public reads',async t=>{
  const directory=await mkdtemp(join(tmpdir(),'site-assets-'));t.after(()=>rm(directory,{recursive:true,force:true}));const assets=createSiteAssets({directory});
  const f=await assets.save(null,{kind:'flyer',title:'Winter flyer',active:false,data:Buffer.from('%PDF-1.4\nexample').toString('base64')});
  assert.equal((await assets.list()).flyers.length,0);assert.equal((await assets.list(true)).flyers.length,1);await assert.rejects(assets.file(f.id),{status:404});
  await assets.save(f.id,{title:f.title,active:true,contractorSlug:'winter-pro'});assert.equal((await assets.list()).flyers[0].contractorSlug,'winter-pro');assert.equal((await assets.file(f.id)).mimeType,'application/pdf');
  await assets.save(f.id,{title:f.title,active:false});await assert.rejects(assets.file(f.id),{status:404});assert.ok((await assets.file(f.id,true)).bytes.length);
  await assert.rejects(assets.save(null,{kind:'logo',title:'Logo',active:true,data:Buffer.from('%PDF-1.4').toString('base64')}),{status:400});await assert.rejects(assets.file('../private'),{status:404});
});
test('branding admin routes require authentication',async t=>{
  const api=createApi({db:{execute:async()=>[[]]},adminKey:'test-key'});await new Promise(r=>api.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>api.close(r)));const base='http://127.0.0.1:'+api.address().port;
  assert.equal((await fetch(base+'/api/admin/site-assets')).status,401);assert.equal((await fetch(base+'/api/admin/site-assets',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status,401);
});
test('authenticated flyer upload publishes through the public API only after approval',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'site-assets-api-'));t.after(()=>rm(dir,{recursive:true,force:true}));const original=process.env.QC_SITE_ASSET_DIR;process.env.QC_SITE_ASSET_DIR=dir;const api=createApi({db:{execute:async()=>[[]]},adminKey:'asset-test'});if(original===undefined)delete process.env.QC_SITE_ASSET_DIR;else process.env.QC_SITE_ASSET_DIR=original;
  await new Promise(r=>api.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>api.close(r)));const base='http://127.0.0.1:'+api.address().port,headers={Authorization:'Bearer asset-test','Content-Type':'application/json'};
  const upload=await fetch(base+'/api/admin/site-assets',{method:'POST',headers,body:JSON.stringify({kind:'flyer',title:'Offer',active:false,data:Buffer.from('%PDF-1.4\nflyer').toString('base64')})});assert.equal(upload.status,200);const item=await upload.json();assert.equal((await fetch(base+'/api/public-site-assets/'+item.id)).status,404);
  const publish=await fetch(base+'/api/admin/site-assets/'+item.id,{method:'POST',headers,body:JSON.stringify({title:'Offer',active:true})});assert.equal(publish.status,200);const file=await fetch(base+'/api/public-site-assets/'+item.id);assert.equal(file.status,200);assert.equal(file.headers.get('content-type'),'application/pdf');assert.match(file.headers.get('content-disposition'),/attachment/);
});
test('project tags are reused exactly, deduplicated case-insensitively and never truncated',()=>{
  assert.deepEqual(mergeProjectTags(['Custom TAG','snow removal'],['custom tag','Snow Removal','driveway clearing']),['Custom TAG','snow removal','driveway clearing']);const full=Array.from({length:25},(_,i)=>'Tag '+i);assert.deepEqual(mergeProjectTags(full,['Extra']),full);
});
test('service organization appends without changing names, primary service or existing assignments',async t=>{
  const auditDir=await mkdtemp(join(tmpdir(),'service-plan-'));t.after(()=>rm(auditDir,{recursive:true,force:true}));let tags=['My Original Tag'],assigned=['existing'];const c={beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>{},release(){},execute:async(sql,args)=>{
    assert.ok(!sql.startsWith('DELETE'));assert.ok(!sql.startsWith('UPDATE users'));
    if(sql.startsWith('SELECT id,title'))return [[{id:'snow',title:'Snow Removal'},{id:'existing',title:'Landscaping'}]];
    if(sql.startsWith('SELECT contractor_id'))return [[{contractor_id:'worker'}]];
    if(sql.startsWith('SELECT id,service'))return [[{id:'worker',service:'Landscaping'}]];
    if(sql.startsWith('SELECT id,name,tags'))return [[{id:'project',name:'Snow Removal',tags:JSON.stringify(tags)}]];
    if(sql.startsWith('SELECT service_id'))return [assigned.map(service_id=>({service_id}))];
    if(sql.startsWith('INSERT INTO contractor_services')){assigned.push(args[1]);return [{affectedRows:1}];}
    if(sql.startsWith('UPDATE contractor_showcase_projects SET tags=')){tags=JSON.parse(args[0]);return [{affectedRows:1}];}assert.fail(sql);
  }};
  const opts={db:{getConnection:async()=>c},plan:{status:'DRAFT_NOT_APPLIED',projects:[{slug:'winter-pro',projectId:'project',originalName:'Snow Removal',suggestedServices:[{id:'snow'}],suggestedAdditionalTags:['snow clearing']}]},apply:true,auditDir};
  await organizeServices(opts);assert.deepEqual(assigned,['existing','snow']);assert.deepEqual(tags,['My Original Tag','Snow Removal','snow clearing']);const second=await organizeServices(opts);assert.equal(second.tagsToAdd,0);assert.equal(second.serviceAssignmentsToAdd,0);
});
