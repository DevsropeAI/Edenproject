import assert from 'node:assert/strict';
import {test} from 'node:test';
import {runServiceCatalogMigration} from './migrations/service-catalog-lifecycle.mjs';

test('migration keeps built-in and distinct services, archiving only duplicate IDs',async()=>{
  const rows=[
    {id:'dup1',title:' house   cleaning ',active:1,image_url:'/photo'},
    {id:'cleaning',title:'House Cleaning',active:1},
    {id:'dup2',title:'WINDOW washing',active:0},
    {id:'keeper',title:'Window Washing',active:1},
    {id:'repair',title:'Window Repair',active:1},
  ];
  const changed=[];
  await runServiceCatalogMigration(null,{connection:{
    query:async sql=>[sql.startsWith('SHOW')?[{Field:'archived_at'}]:rows],
    execute:async (sql,args)=>{
      if(sql.startsWith('UPDATE services SET active=0'))changed.push(args[0]);
      else assert.match(sql,/^INSERT INTO schema_migrations/);
    },beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>assert.fail('Unexpected rollback'),
  }});
  assert.deepEqual(changed.sort(),['dup1','dup2']);
});
