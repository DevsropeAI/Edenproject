import test from 'node:test';
import assert from 'node:assert/strict';
import {canonicalServices,projectServiceTitles,projectMatchesService} from '../shared/service-taxonomy.mjs';
import {syncProjectServices} from './project-service-sync.mjs';
test('aliases collapse without merging design and remodeling; scope and suppliers are respected',()=>{
  assert.equal(canonicalServices([{id:'a',title:'General Contractor'},{id:'b',title:'General Contractors'},{id:'c',title:'Gerernal Contractor'}]).length,1);
  assert.ok(projectServiceTitles({name:'Modern Kitchen Renovation'}).includes('Kitchen & Bath Remodelers'));
  assert.ok(!projectServiceTitles({name:'Kitchen Design'}).includes('Kitchen & Bath Remodelers'));
  assert.deepEqual(projectServiceTitles({name:'Deck & Pool Removal'}),['Junk Removal']);
  assert.ok(!projectServiceTitles({name:'Outdoor Kitchens'},{supplier:true}).includes('Kitchen & Bath Remodelers'));
  assert.equal(projectMatchesService({name:'Flooring Installation'}, {title:'Snow Removal'}),false);
  assert.deepEqual(projectServiceTitles({name:'FiberGlass insulation'}),[]);
});
test('sync previews then adds missing service/list links without replacing existing selections; second apply is empty',async()=>{
  let assigned=[],lists=[{id:'old',name:'Snow Removal',projectIds:['historic-project']}];
  const run=async(sql,...args)=>{
    assert.ok(!/DELETE|UPDATE users|UPDATE contractor_showcase_projects/.test(sql));
    if(sql.startsWith('SELECT id,title'))return [{id:'snow',title:'Snow Removal'}];
    if(sql.startsWith('SELECT id,name,tags'))return [{id:'new',name:'Snow Removal',tags:'[]'}];
    if(sql.startsWith('SELECT slug'))return [{slug:'snow-pro'}];
    if(sql.startsWith('SELECT id,name,project_ids'))return lists;
    if(sql.startsWith('SELECT service_id'))return assigned.map(service_id=>({service_id}));
    if(sql.startsWith('INSERT IGNORE')){assigned.push(args[1]);return [];}
    if(sql.startsWith('UPDATE contractor_list_categories')){lists[0].projectIds=JSON.parse(args[0]);return [];}
    assert.fail(sql);
  };
  const preview=await syncProjectServices(run,'pro',{apply:false});assert.equal(preview.changes.length,1);assert.deepEqual(assigned,[]);assert.deepEqual(lists[0].projectIds,['historic-project']);
  await syncProjectServices(run,'pro');assert.deepEqual(assigned,['snow']);assert.deepEqual(lists[0].projectIds,['historic-project','new']);
  assert.deepEqual((await syncProjectServices(run,'pro')).changes,[]);
});
