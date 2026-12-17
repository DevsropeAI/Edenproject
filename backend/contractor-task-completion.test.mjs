import {test} from 'node:test';
import assert from 'node:assert/strict';
import {completeContractorTask,startContractorTask} from './contractor-task-completion.mjs';
function fixture(patch={},taskPatch={}){
  const row={id:1,assigned_contractor_id:'worker',details:{adminWorkflow:{stage:'project',tasks:[{id:'task1',contractorId:'worker',status:'scheduled',title:'Install',endsAt:'2026-12-20T18:00:00Z',...taskPatch}]}},...patch};
  let saved,rolledBack=false;
  const c={beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>{rolledBack=true;},release:()=>{},execute:async(sql,args)=>{
    if(sql.startsWith('SELECT'))return [[row]];
    saved=JSON.parse(args[0]);return [{affectedRows:1}];
  }};
  return {db:{getConnection:async()=>c},saved:()=>saved,rolledBack:()=>rolledBack};
}
const user={id:'worker',role:'contractor'};
test('own task completion is persisted without changing title or deadline; repeat is idempotent',async()=>{
  const f=fixture();const result=await completeContractorTask(f.db,user,1,'task1');
  const task=f.saved().adminWorkflow.tasks[0];
  assert.equal(result.status,'completed');assert.equal(task.completedBy,'worker');assert.equal(task.title,'Install');assert.equal(task.endsAt,'2026-12-20T18:00:00Z');
  const repeat=fixture({},task);await completeContractorTask(repeat.db,user,1,'task1');assert.equal(repeat.saved(),undefined);
});
test('customers, other assignees, cancelled tasks, deleted projects and unknown tasks cannot complete',async()=>{
  for(const [f,caller,id,status] of [
    [fixture(),{...user,role:'customer'},'task1',403],
    [fixture({contractor_id:'another'}),user,'task1',404],
    [fixture({}, {contractorId:'another'}),user,'task1',404],
    [fixture({}, {status:'cancelled'}),user,'task1',409],
    [fixture({details:{customerDeleted:true}}),user,'task1',404],
    [fixture(),user,'unknown',404],
  ]){await assert.rejects(completeContractorTask(f.db,caller,1,id),{status});assert.equal(f.saved(),undefined);}
});

test('starting an assigned task preserves all existing scheduling information',async()=>{
  const f=fixture({},{
    workDate:'2026-12-18',
    createdAt:'2026-12-17T10:00:00Z',
    instructions:'Use approved materials'
  });

  const result=await startContractorTask(f.db,user,1,'task1');
  const task=f.saved().adminWorkflow.tasks[0];

  assert.equal(result.status,'in_progress');
  assert.equal(task.status,'in_progress');
  assert.equal(task.workDate,'2026-12-18');
  assert.equal(task.createdAt,'2026-12-17T10:00:00Z');
  assert.equal(task.instructions,'Use approved materials');
  assert.equal(task.endsAt,'2026-12-20T18:00:00Z');
  assert.equal(task.completedAt,undefined);
  assert.equal(task.completedBy,undefined);
});

test('repeated start is idempotent',async()=>{
  const f=fixture({},{
    status:'in_progress',
    updatedAt:'2026-12-17T10:00:00Z'
  });

  const result=await startContractorTask(f.db,user,1,'task1');

  assert.equal(result.status,'in_progress');
  assert.equal(f.saved(),undefined);
});

test('contractor cannot start unauthorized, cancelled or completed tasks',async()=>{
  for(const [f,caller,id,status] of [
    [fixture(),{...user,role:'customer'},'task1',403],
    [fixture({contractor_id:'another'}),user,'task1',404],
    [fixture({},{contractorId:'another'}),user,'task1',404],
    [fixture({},{status:'cancelled'}),user,'task1',409],
    [fixture({},{status:'completed'}),user,'task1',409],
    [fixture({details:{customerDeleted:true}}),user,'task1',404],
    [fixture(),user,'unknown',404],
  ]){
    await assert.rejects(
      startContractorTask(f.db,caller,1,id),
      {status}
    );
    assert.equal(f.saved(),undefined);
  }
});
