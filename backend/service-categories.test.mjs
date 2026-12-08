import { test } from 'node:test';
import assert from 'node:assert/strict';
import { categoryAdmin, validateCategory } from './service-categories.mjs';
import { catalogAdmin } from './catalog-routes.mjs';
import { createApi } from './server.mjs';
import { runServiceCategoriesMigration } from './migrations/runner.mjs';

test('category migration resumes partially applied schema and skips applied versions under lock', async () => {
  let applied=false;
  let tables=false;
  let column=false;
  let foreign=false;
  const ddl=[];
  const c={release(){},query:async(sql)=>{
    if(sql.includes('GET_LOCK'))return [[{acquired:1}]];
    if(sql.startsWith('CREATE TABLE'))tables=true;
    if(sql.startsWith('ALTER TABLE'))foreign=true;
    ddl.push(sql);return [[]];
  },execute:async(sql,args)=>{
    if(sql.includes('information_schema.TABLES'))return [[{n:args[0]==='schema_migrations'||tables?1:0}]];
    if(sql.startsWith('SELECT version'))return [args[0]==='002_services_pricing'||applied?[{version:args[0]}]:[]];
    if(sql.includes('COUNT(*)')&&sql.includes('COLUMNS'))return [[{n:column?1:0}]];
    if(sql.includes('SELECT TABLE_NAME, COLUMN_TYPE'))return [[{COLUMN_TYPE:'int unsigned'},{COLUMN_TYPE:'int unsigned'}]];
    if(sql.includes('TABLE_CONSTRAINTS'))return [[{n:foreign?1:0}]];
    if(sql.startsWith('INSERT IGNORE')){applied=true;return [{}];}
    assert.fail(sql);
  }};
  // Simulate an interrupted run where the table and nullable column exist.
  tables=true;column=true;
  const db={getConnection:async()=>c};
  assert.equal((await runServiceCategoriesMigration(db)).status,'applied');
  assert.equal(ddl.filter(sql=>sql.startsWith('CREATE TABLE')).length,0);
  assert.equal(ddl.filter(sql=>sql.includes('ADD COLUMN')).length,0);
  assert.equal(ddl.filter(sql=>sql.includes('ADD CONSTRAINT')).length,1);
  assert.equal((await runServiceCategoriesMigration(db)).status,'skipped');
  assert.equal(ddl.filter(sql=>sql.includes('ADD CONSTRAINT')).length,1);
});

test('category creation validates names and reports duplicates', async () => {
  const invoke = (name, run) => categoryAdmin({path:'/api/admin/service-categories',method:'POST',enabled:true,read:async()=>({name}),run});
  for (const name of ['', 'x', 'a'.repeat(81), null]) await assert.rejects(invoke(name,()=>assert.fail()),{status:400});
  await assert.rejects(invoke('Cleaning',async()=>{throw Object.assign(new Error(),{code:'ER_DUP_ENTRY'});}),{status:409});
  assert.deepEqual(await invoke(' Outdoor & Garden ',async(sql,name)=>{
    assert.equal(name,'Outdoor & Garden'); return {insertId:7};
  }),{saved:true,id:7});
});
test('category assignment rejects missing categories and preserves nullable fallback', async () => {
  await validateCategory(null,()=>assert.fail());
  await assert.rejects(validateCategory(7,async()=>[]),{status:400});
  await assert.rejects(validateCategory('7',()=>assert.fail()),{status:400});
  const calls=[];
  await catalogAdmin({path:'/api/admin/services',method:'POST',categoriesEnabled:true,
    read:async()=>({title:'Bathroom Remodeling',priceCents:10000,status:'Active',categoryId:7}),
    run:async(sql,...args)=>{calls.push([sql,args]);return sql.startsWith('SELECT')?[{id:7}]:{affectedRows:1};}});
  assert.match(calls[1][0],/category_id/);
  assert.equal(calls[1][1].at(-1),7);
});
test('categories fail gracefully before migration and require admin authorization', async () => {
  await assert.rejects(categoryAdmin({path:'/api/admin/service-categories',enabled:false}),{status:503});
  const api=createApi({db:{execute:async()=>assert.fail()},adminKey:'admin',servicesPricing:true,serviceCategories:true});
  const status=await new Promise(resolve=>api.emit('request',{method:'POST',url:'/api/admin/service-categories',headers:{authorization:'Bearer customer'},socket:{remoteAddress:'127.0.0.1'}},{setHeader(){},writeHead(code){this.code=code;return this;},end(){resolve(this.code);}}));
  assert.equal(status,401);
});
