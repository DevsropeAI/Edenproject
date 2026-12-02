import {test} from 'node:test';
import assert from 'node:assert/strict';
import {contractorActivity} from './contractor-activity.mjs';
import {createApi} from './server.mjs';
const id='a'.repeat(64);
test('admin contractor activity relates shared GPS to customer and destination without exposing assignment chat',async()=>{
  const rows=[{id:1,status:'enRoute',contractor_id:id,latitude:31,longitude:74,shared_at:Date.now(),customer_name:'Example customer',details:{serviceTitle:'Snow Removal',property:{address:'Example Street',pin:{latitude:31.1,longitude:74.1}},contactPhone:'+12025550123'}},
    {id:2,status:'completed',contractor_id:id,details:{service:'lawn'}},
    {id:3,status:'searching',contractor_id:null,details:{assignmentHistory:[{contractorId:id,status:'arrived',at:'2026-12-01',messages:[{text:'Private history'}]}]}}];
  const data=await contractorActivity(async(sql,...args)=>{assert.ok(args.every(value=>value===id));return sql.startsWith('SELECT id,name')?[{id,name:'Example contractor'}]:rows;},id);
  assert.equal(data.completedCount,1);assert.equal(data.jobs.length,3);assert.equal(data.jobs[0].tracking.live,true);assert.equal(data.jobs[0].customerName,'Example customer');assert.equal(data.jobs[0].address,'Example Street');assert.equal(data.jobs[2].relationship,'Previous contractor');
  assert.doesNotMatch(JSON.stringify(data),/Private history|contactPhone|12025550123/);
});
test('stale GPS is labelled paused and never shown as a live or completed journey',async()=>{
  const data=await contractorActivity(async sql=>sql.startsWith('SELECT id,name')?[{id,name:'Example'}]:[
    {id:1,status:'enRoute',contractor_id:id,latitude:31,longitude:74,shared_at:Date.now()-60000,details:{}},
    {id:2,status:'completed',contractor_id:id,latitude:31,longitude:74,shared_at:Date.now(),details:{}}],id);
  assert.equal(data.jobs[0].tracking.live,false);assert.equal(data.jobs[1].tracking,null);
  await assert.rejects(contractorActivity(async()=>[],id),{status:404});
});
test('contractor activity API requires admin authentication',async()=>{
  const api=createApi({adminKey:'example-key',db:{execute:async sql=>[sql.startsWith('SELECT id,name')?[{id,name:'Example'}]:[]]}});
  const request=token=>new Promise(resolve=>api.emit('request',{method:'GET',url:`/api/admin/contractors/${id}/activity`,headers:{authorization:'Bearer '+token},socket:{remoteAddress:'127.0.0.1'}},{setHeader(){},writeHead(status){this.status=status;return this;},end(value){resolve({status:this.status,data:JSON.parse(value)});}}));
  assert.equal((await request('wrong')).status,401);const response=await request('example-key');assert.equal(response.status,200);assert.equal(response.data.contractor.id,id);assert.deepEqual(response.data.jobs,[]);
});
