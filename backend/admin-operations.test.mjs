import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createAdminOperations,validateTask} from './admin-operations.mjs';

const contractor='a'.repeat(64);
const schedule={title:'Install cabinets',instructions:'Use the approved plan.',startsAt:'2026-12-20T14:00:00.000Z',endsAt:'2026-12-20T18:00:00.000Z',timeZone:'America/Toronto',status:'scheduled'};
function fixture(overrides={}){
  let row={id:12,version:3,status:'searching',contractor_id:null,assigned_contractor_id:contractor,details:{serviceTitle:'Kitchen',property:{address:'Example address'},customerQuotation:{status:'approved'},notes:'Customer notes'},...overrides};
  let commits=0,rollbacks=0,releases=0;
  const c={beginTransaction:async()=>{},commit:async()=>{commits++},rollback:async()=>{rollbacks++},release:()=>{releases++},execute:async(sql,args)=>{
    if(sql.startsWith('SELECT * FROM bookings'))return [[row]];
    if(sql.startsWith('SELECT id FROM users'))return [[{id:contractor}]];
    if(sql.startsWith('UPDATE bookings')){row={...row,details:JSON.parse(args[0]),version:row.version+1};return [{affectedRows:1}];}
    throw Error(sql);
  }};
  return {api:createAdminOperations({getConnection:async()=>c}),get row(){return row},get commits(){return commits},get rollbacks(){return rollbacks},get releases(){return releases}};
}

test('assigned lead converts once, preserves booking and quotation; tasks can be scheduled and edited',async()=>{
  const f=fixture();
  const result=await f.api.mutate(12,{action:'convert',version:3,projectName:'Kitchen remodel'});
  assert.equal(result.stage,'project');assert.equal(f.row.status,'searching');assert.equal(f.row.assigned_contractor_id,contractor);
  assert.equal(f.row.details.notes,'Customer notes');assert.equal(f.row.details.customerQuotation.status,'approved');
  await assert.rejects(f.api.mutate(12,{action:'convert',version:4,projectName:'Duplicate'}),{status:409});
  await f.api.mutate(12,{action:'saveTask',version:4,...schedule});
  const task=f.row.details.adminWorkflow.tasks[0];assert.equal(task.contractorId,contractor);assert.equal(task.timeZone,'America/Toronto');
  await f.api.mutate(12,{action:'saveTask',version:5,...schedule,taskId:task.id,status:'completed'});
  assert.equal(f.row.details.adminWorkflow.tasks.length,1);assert.equal(f.row.details.adminWorkflow.tasks[0].status,'completed');
  assert.equal(f.commits,3);assert.equal(f.rollbacks,1);assert.equal(f.releases,4);
});

for(const [name,override] of [['unassigned',{assigned_contractor_id:null}],['deleted request',{details:{customerDeleted:true}}]]){
  test('conversion rejects '+name,async()=>{
    const f=fixture(override);await assert.rejects(f.api.mutate(12,{action:'convert',version:3,projectName:'Project'}),{status:409});
    assert.equal(f.commits,0);assert.equal(f.rollbacks,1);assert.equal(f.releases,1);
  });
}
test('stale versions and lead task scheduling are rejected',async()=>{
  const f=fixture();
  await assert.rejects(f.api.mutate(12,{action:'convert',version:2,projectName:'Project'}),{status:409});
  await assert.rejects(f.api.mutate(12,{action:'saveTask',version:3,...schedule}),{status:409});
  assert.equal(f.commits,0);
});
test('date-only assignment preserves booking identity, quotation and creation date',async()=>{
  const f=fixture({
    details:{
      serviceTitle:'Kitchen',
      customerQuotation:{status:'approved'},
      notes:'Preserve customer notes'
    }
  });

  await f.api.mutate(12,{
    action:'convert',
    version:3,
    projectName:'Kitchen renovation'
  });

  const body={
    action:'saveTask',
    version:4,
    title:'Install cabinets',
    instructions:'Use approved materials.',
    phase:'Installation',
    status:'scheduled',
    workDate:'2026-12-18',
    startsAt:null,
    endsAt:null,
    timeZone:'America/Toronto'
  };

  await f.api.mutate(12,body);

  const task=f.row.details.adminWorkflow.tasks[0];

  assert.equal(task.workDate,'2026-12-18');
  assert.equal(task.startsAt,null);
  assert.equal(task.endsAt,null);
  assert.equal(task.status,'scheduled');
  assert.ok(task.createdAt);
  assert.equal(task.contractorId,contractor);
  assert.equal(f.row.details.customerQuotation.status,'approved');
  assert.equal(f.row.details.notes,'Preserve customer notes');
  assert.equal(f.row.status,'searching');

  await f.api.mutate(12,{
    ...body,
    version:5,
    taskId:task.id,
    workDate:'2026-12-21'
  });

  const updated=f.row.details.adminWorkflow.tasks[0];

  assert.equal(updated.id,task.id);
  assert.equal(updated.createdAt,task.createdAt);
  assert.equal(updated.workDate,'2026-12-21');
  assert.equal(f.row.details.adminWorkflow.tasks.length,1);
});

test('invalid date-only assignments are rejected',()=>{
  for(const workDate of [
    '2026-02-30',
    '2026-13-01',
    '18/12/2026',
    '2026-12-18T09:00:00Z'
  ]){
    assert.throws(
      ()=>validateTask({...schedule,workDate},contractor),
      {status:400}
    );
  }
});

test('invalid times, zones and statuses cannot be saved',()=>{
  for(const patch of [{endsAt:schedule.startsAt},{startsAt:'not a date'},{timeZone:'Invalid/Zone'},{timeZone:null},{status:'won'},{title:' '}]){
    assert.throws(()=>validateTask({...schedule,...patch},contractor),{status:400});
  }
});
test('task id from another project cannot be edited',async()=>{
  const f=fixture({details:{adminWorkflow:{stage:'project',tasks:[]}}});
  await assert.rejects(f.api.mutate(12,{action:'saveTask',version:3,taskId:'another-task',...schedule}),{status:404});
});
test('admin list retains lead/project identity and omits customer-deleted records',async()=>{
  const api=createAdminOperations({execute:async()=>[[
    {id:1,status:'searching',details:JSON.stringify({service:'Painting'}),assigned_contractor_id:contractor,subcontractor_name:'Alex'},
    {id:2,status:'accepted',details:{adminWorkflow:{stage:'project',projectName:'Renovation',tasks:[]}}},
    {id:3,details:{customerDeleted:true}},
  ]]});
  const {records}=await api.list();assert.equal(records.length,2);assert.equal(records[0].stage,'lead');assert.equal(records[0].contractorId,contractor);assert.equal(records[1].stage,'project');assert.equal(records[1].title,'Renovation');
});

test('operations API requires the admin key for both reads and writes',async t=>{
  const {createApi}=await import('./server.mjs');
  const {once}=await import('node:events');
  let reads=0;
  const server=createApi({adminKey:'test-operations-admin',db:{execute:async()=>{reads++;return [[]]}},pricing_mode:'calculated_quote'});
  server.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const base=`http://127.0.0.1:${server.address().port}/api/admin/operations`;
  for(const method of ['GET','POST']){
    const response=await fetch(base+(method==='POST'?'/12':''),{method,headers:{Authorization:'Bearer non-admin'}});
    assert.equal(response.status,401);
  }
  assert.equal(reads,0);
  const response=await fetch(base,{headers:{Authorization:'Bearer test-operations-admin'}});
  assert.equal(response.status,200);assert.deepEqual(await response.json(),{records:[]});
});


for(const status of ['searching','completed','cancelled'])for(const quotation of ['pending','rejected','approved']){
  test(`admin converts and schedules independently: ${status}, quote ${quotation}`,async()=>{
    const f=fixture({status,details:{customerQuotation:{status:quotation}}});
    await f.api.mutate(12,{action:'convert',version:3,projectName:'Admin controlled project'});
    await f.api.mutate(12,{action:'saveTask',version:4,...schedule});
    assert.equal(f.row.status,status);assert.equal(f.row.details.customerQuotation.status,quotation);
    assert.equal(f.row.details.adminWorkflow.tasks.length,1);
  });
}

test('one project retains multiple independent tasks when creating and editing sequentially',async()=>{
  const f=fixture();await f.api.mutate(12,{action:'convert',version:3,projectName:'Multiple tasks'});
  for(let i=0;i<3;i++)await f.api.mutate(12,{action:'saveTask',version:4+i,...schedule,title:'Task '+(i+1)});
  const tasks=f.row.details.adminWorkflow.tasks;assert.equal(tasks.length,3);assert.equal(new Set(tasks.map(t=>t.id)).size,3);
  await f.api.mutate(12,{action:'saveTask',version:7,...schedule,taskId:tasks[1].id,title:'Updated task 2'});
  assert.deepEqual(f.row.details.adminWorkflow.tasks.map(t=>t.title),['Task 1','Updated task 2','Task 3']);
});

test('custom admin workflow statuses and colors persist without changing quotation or booking status',async()=>{
  const f=fixture();await f.api.mutate(12,{action:'setStatus',version:3,status:'Site Prep',color:'#34C9BC'});
  assert.equal(f.row.details.adminWorkflow.status,'Site Prep');assert.equal(f.row.details.adminWorkflow.statusColor,'#34C9BC');assert.equal(f.row.status,'searching');assert.equal(f.row.details.customerQuotation.status,'approved');
  await f.api.mutate(12,{action:'convert',version:4,projectName:'Renovation'});assert.equal(f.row.details.adminWorkflow.status,'Open');
  await f.api.mutate(12,{action:'setStatus',version:5,status:'Permitting',color:'#DEBB53'});
  await f.api.mutate(12,{action:'saveTask',version:6,...schedule,phase:'Site preparation'});
  assert.equal(f.row.details.adminWorkflow.status,'Permitting');assert.equal(f.row.details.adminWorkflow.tasks[0].phase,'Site preparation');
  await assert.rejects(f.api.mutate(12,{action:'setStatus',version:7,status:'Bad color',color:'url(unsafe)'}),{status:400});
});
test('unassigned leads can have their admin-managed stage updated',async()=>{const f=fixture({assigned_contractor_id:null});await f.api.mutate(12,{action:'setStatus',version:3,status:'Contacted',color:'#AA7733'});assert.equal(f.row.details.adminWorkflow.status,'Contacted');});

test('admin mutations retain notification history for conversion and every task change',async()=>{
 const f=fixture();await f.api.mutate(12,{action:'convert',version:3,projectName:'Notification project'});
 await f.api.mutate(12,{action:'saveTask',version:4,...schedule});
 const task=f.row.details.adminWorkflow.tasks[0];
 await f.api.mutate(12,{action:'saveTask',version:5,...schedule,taskId:task.id,startsAt:'2026-12-21T14:00:00.000Z',endsAt:'2026-12-21T18:00:00.000Z'});
 await f.api.mutate(12,{action:'saveTask',version:6,...schedule,taskId:task.id,startsAt:'2026-12-21T14:00:00.000Z',endsAt:'2026-12-21T18:00:00.000Z',status:'completed'});
 const events=f.row.details.contractorEvents;assert.equal(events.length,4);assert.equal(new Set(events.map(e=>e.id)).size,4);assert.deepEqual(events.map(e=>e.category),['projects','schedules','schedules','tasks']);assert.ok(events.every(e=>e.contractorId===contractor));
});

test('unassigned lead retains internal notes and calls through assignment and conversion',async()=>{
  const f=fixture({assigned_contractor_id:null});
  await f.api.mutate(12,{action:'addNote',version:3,content:'Customer prefers afternoon calls.'});
  assert.equal(f.row.details.adminWorkflow.notes[0].content,'Customer prefers afternoon calls.');
  await f.api.mutate(12,{action:'addCallLog',version:4,content:'Left callback details',direction:'outgoing',outcome:'voicemail',calledAt:'2026-12-20T14:00:00Z',durationMinutes:2,contact:'Customer'});
  assert.equal(f.row.details.adminWorkflow.callLogs[0].durationMinutes,2);
  assert.equal(f.row.details.notes,'Customer notes');
  await assert.rejects(f.api.mutate(12,{action:'addNote',version:4,content:'stale'}),{status:409});
  await assert.rejects(f.api.mutate(12,{action:'addNote',version:5,content:'  '}),{status:400});
  await assert.rejects(f.api.mutate(12,{action:'addCallLog',version:5,content:'bad',direction:'outgoing',outcome:'answered',calledAt:'invalid',durationMinutes:-1}),{status:400});
  assert.equal(f.row.version,5);
});
