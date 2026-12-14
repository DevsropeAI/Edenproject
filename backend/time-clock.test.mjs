import test from 'node:test';
import assert from 'node:assert/strict';
import {createTimeClock,dateOnly,elapsedMilliseconds} from './time-clock.mjs';
import {validateTask} from './admin-operations.mjs';
const worker={id:'a'.repeat(64),role:'contractor'};
function fixture(){
  let stamp=Date.UTC(2026,11,14,9),entries=[];
  const booking={id:1,assigned_contractor_id:worker.id,details:{adminWorkflow:{stage:'project',projectName:'Kitchen',tasks:[{id:'task1',contractorId:worker.id,title:'Cabinets',status:'scheduled'}]}}};
  let snapshot;
  const execute=async(sql,args=[])=>{
    if(sql.startsWith('SELECT * FROM bookings'))return [[booking]];
    if(sql.startsWith('SELECT id FROM contractor_time_entries'))return [entries.filter(e=>e.contractor_id===args[0]&&['running','paused'].includes(e.status))];
    if(sql.startsWith('INSERT INTO contractor_time_entries')){
      const [id,contractor_id,booking_id,task_id,subject,project_title,task_title,work_date,time_zone,started_at_ms,running_since_ms,created_at_ms,updated_at_ms]=args;
      if(entries.some(e=>e.contractor_id===contractor_id&&['running','paused'].includes(e.status)))throw Object.assign(Error('duplicate'),{code:'ER_DUP_ENTRY'});
      entries.push({id,contractor_id,booking_id,task_id,subject,project_title,task_title,work_date,time_zone,started_at_ms,running_since_ms,created_at_ms,updated_at_ms,status:'running',elapsed_ms:0});return [{affectedRows:1}];
    }
    if(sql.startsWith('SELECT * FROM contractor_time_entries'))return [entries.filter(e=>e.id===args[0]&&e.contractor_id===args[1])];
    if(sql.startsWith('UPDATE contractor_time_entries SET status=?')){const [status,elapsed_ms,running_since_ms,stopped_at_ms,updated_at_ms,id]=args;Object.assign(entries.find(e=>e.id===id),{status,elapsed_ms,running_since_ms,stopped_at_ms,updated_at_ms});return [{affectedRows:1}];}
    if(sql.includes("SET status='approved'")){const e=entries.find(e=>e.id===args[2]&&e.status==='submitted');if(e)Object.assign(e,{status:'approved',approved_at_ms:args[0]});return [{affectedRows:e?1:0}];}
    if(sql.startsWith('SELECT t.*'))return [entries.filter(e=>!sql.includes('t.contractor_id=?')||e.contractor_id===args[0]).map(e=>({...e,contractor_name:'Worker'}))];
    if(sql.startsWith('SELECT id,name,email'))return [[{id:worker.id,name:'Worker'}]];
    throw Error(sql);
  };
  const c={execute,beginTransaction:async()=>{snapshot=structuredClone(entries);},commit:async()=>{},rollback:async()=>{entries=snapshot;},release:()=>{}};
  return {clock:createTimeClock({execute,getConnection:async()=>c},{enabled:true,now:()=>stamp}),booking,advance:ms=>{stamp+=ms;},rows:()=>entries};
}
const start={action:'start',projectId:'1',taskId:'task1',subject:'Install cabinets',workDate:'2026-12-14',timeZone:'Asia/Karachi',createdAt:0,startedAt:0};
test('server timestamps survive reload, exclude paused time, and retain approved history',async()=>{
  const f=fixture(),opened=await f.clock.mutate(worker,start);
  assert.notEqual(f.rows()[0].created_at_ms,0);assert.equal(f.rows()[0].task_title,'Cabinets');
  f.advance(3600000);
  assert.equal((await f.clock.list(worker)).entries[0].elapsedMs,3600000);
  await f.clock.mutate(worker,{action:'pause',id:opened.id});
  f.advance(1800000);
  assert.equal((await f.clock.list(worker)).entries[0].elapsedMs,3600000);
  await f.clock.mutate(worker,{action:'resume',id:opened.id});f.advance(1800000);
  await f.clock.mutate(worker,{action:'stop',id:opened.id});
  await f.clock.mutate(worker,{action:'stop',id:opened.id});
  assert.equal((await f.clock.list(worker)).entries[0].elapsedMs,5400000);
  await f.clock.approve(opened.id);f.advance(9999999);
  assert.equal((await f.clock.list(worker)).entries[0].elapsedMs,5400000);
  await assert.rejects(f.clock.mutate(worker,{action:'resume',id:opened.id}),{status:409});
  assert.equal(f.booking.details.adminWorkflow.tasks[0].status,'scheduled');
});
test('one open timer, assigned projects/tasks and ownership are enforced',async()=>{
  const f=fixture();
  await assert.rejects(f.clock.mutate({...worker,role:'customer'},start),{status:403});
  await assert.rejects(f.clock.mutate({...worker,id:'other'},start),{status:403});
  await assert.rejects(f.clock.mutate(worker,{...start,taskId:'another'}),{status:409});
  const opened=await f.clock.mutate(worker,start);
  await assert.rejects(f.clock.mutate(worker,start),{status:409});
  await assert.rejects(f.clock.mutate({...worker,id:'other'},{action:'stop',id:opened.id}),{status:404});
  assert.equal((await f.clock.list({...worker,id:'other'})).entries.length,0);
  await assert.rejects(f.clock.approve(opened.id),{status:409});
  await f.clock.mutate(worker,{action:'pause',id:opened.id});
  f.booking.assigned_contractor_id='other';
  await assert.rejects(f.clock.mutate(worker,{action:'resume',id:opened.id}),{status:403});
  await f.clock.mutate(worker,{action:'stop',id:opened.id});
  assert.equal(f.rows()[0].status,'submitted');
});
test('invalid inputs fail and disabled clock gives an actionable migration error',async()=>{
  assert.throws(()=>dateOnly('2026-02-31'),{status:400});
  assert.equal(elapsedMilliseconds({elapsed_ms:500,status:'running',running_since_ms:2000},1000),500);
  const f=fixture();
  for(const patch of [{subject:''},{timeZone:'Fake/Zone'},{workDate:'invalid'},{action:'overwrite'}])await assert.rejects(f.clock.mutate(worker,{...start,...patch}),{status:400});
  await assert.rejects(createTimeClock(null).list(worker),{status:503});
});
test('task schedules are optional; work date and automatic creation survive edits',()=>{
  const base={title:'Site inspection',instructions:'Check access',phase:'Preparation',status:'scheduled',timeZone:'Asia/Karachi',workDate:'2026-12-14'};
  const task=validateTask(base,worker.id);
  assert.equal(task.startsAt,null);assert.equal(task.endsAt,null);assert.ok(task.createdAt);
  const edit=validateTask({...base,status:'in_progress'},worker.id,task);assert.equal(edit.createdAt,task.createdAt);
  assert.throws(()=>validateTask({...base,workDate:'2026-02-31'},worker.id),{status:400});
  assert.throws(()=>validateTask({...base,startsAt:'2026-12-14T10:00:00Z',endsAt:'2026-12-14T09:00:00Z'},worker.id),{status:400});
});
