import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {dumpTable} from './scripts/inspect-showcase-backup.mjs';
import {recover} from './scripts/recover-missing-showcase.mjs';
import {createContractorShowcase} from './contractor-showcase.mjs';
const contractor='a'.repeat(64),projectId='11111111-1111-4111-8111-111111111111',mediaId='22222222-2222-4222-8222-222222222222';
test('dump parser reads escaped text without executing SQL',()=>{
  const sql="CREATE TABLE `example` (\n  `id` int,\n  `name` text,\n  `value` text\n) ENGINE=InnoDB;\nINSERT INTO `example` VALUES (1,'Kitchen \\'Design\\'','line\\nnext'),(2,'Cabinets',NULL);";
  const rows=dumpTable(sql,'example');assert.equal(rows[0].name,"Kitchen 'Design'");assert.equal(rows[0].value,'line\nnext');assert.equal(rows[1].value,null);
});
test('add-only ZIP calls cannot edit a gallery or replace its images',async()=>{
  const api=createContractorShowcase({db:{getConnection:async()=>assert.fail('No database write allowed')},enabled:true});
  await assert.rejects(api.saveEntity(contractor,'projects',{name:'Changed',addOnly:true},projectId),/cannot edit/);
  await assert.rejects(api.uploadMedia(contractor,{ownerType:'project_image',ownerId:projectId,replacementId:mediaId,addOnly:true}),/cannot replace/);
  await assert.rejects(api.uploadMedia(contractor,{ownerType:'project_cover',ownerId:projectId,addOnly:true}),/cannot replace/);
});
test('recovery previews, appends only, preserves current records and is idempotent',async t=>{
  const root=await mkdtemp(join(tmpdir(),'showcase-recovery-test-'));t.after(()=>rm(root,{recursive:true,force:true}));
  const packageDir=join(root,'package'),mediaDir=join(root,'media');await mkdir(join(packageDir,'files'),{recursive:true});
  const bytes=Buffer.from('verified-backup-file'),key=mediaId+'.webp';await writeFile(join(packageDir,'files',key),bytes);
  const p={id:projectId,contractor_id:contractor,name:'Old Kitchen',sort_order:0};
  const m={id:mediaId,contractor_id:contractor,owner_type:'project_image',owner_id:projectId,media_type:'image',storage_key:key,size_bytes:bytes.length,sort_order:0};
  const data={format:1,contractorId:contractor,slug:'ak-home-star-builders',projects:[p],media:[m],files:{[key]:{hash:createHash('sha256').update(bytes).digest('hex')}}};
  const rows={contractor_showcase_projects:[{id:'current',contractor_id:contractor,name:'Keep my new project',sort_order:4}],contractor_showcase_media:[]};
  let snapshot;
  const c={beginTransaction:async()=>{snapshot=structuredClone(rows)},rollback:async()=>{for(const k of Object.keys(rows))rows[k]=snapshot[k]},commit:async()=>{},release(){},execute:async(sql,args)=>{
    assert.ok(!/^(UPDATE|DELETE|REPLACE)/.test(sql),'Never overwrite existing rows');
    if(sql.startsWith('SELECT id FROM users'))return [[{id:contractor}]];
    if(sql.startsWith('SELECT contractor_id,slug'))return [[{contractor_id:contractor,slug:data.slug}]];
    const table=sql.includes('contractor_showcase_projects')?'contractor_showcase_projects':'contractor_showcase_media';
    if(sql.startsWith('SELECT *'))return [structuredClone(rows[table])];
    if(sql.startsWith('SELECT id,'))return [[rows[table].find(row=>row.id===args[0])].filter(Boolean)];
    if(sql.startsWith('INSERT INTO')){const keys=[...sql.matchAll(/`([^`]+)`/g)].map(m=>m[1]);rows[table].push(Object.fromEntries(keys.map((key,i)=>[key,args[i]])));return [{affectedRows:1}];}
    assert.fail(sql);
  },query:async(sql)=>{const table=sql.includes('projects')?'contractor_showcase_projects':'contractor_showcase_media';return [Object.keys(table.includes('projects')?p:m).map(Field=>({Field}))]}};
  const options={db:{getConnection:async()=>c},data,packageDir,mediaDir,auditDir:join(root,'audit')};
  await recover(options);assert.equal(rows.contractor_showcase_projects.length,1);
  await recover({...options,apply:true});assert.equal(rows.contractor_showcase_projects.length,2);assert.equal(rows.contractor_showcase_projects[0].name,'Keep my new project');assert.equal(rows.contractor_showcase_projects[1].sort_order,5);
  await recover({...options,apply:true});assert.equal(rows.contractor_showcase_projects.length,2);assert.equal(rows.contractor_showcase_media.length,1);assert.deepEqual(await readFile(join(mediaDir,key)),bytes);
  await writeFile(join(packageDir,'files',key),'corrupted');await assert.rejects(recover({...options,apply:true}),/checksum mismatch/);assert.equal(rows.contractor_showcase_projects.length,2);
});
