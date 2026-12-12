import {test} from 'node:test';
import assert from 'node:assert/strict';
import {contractorWorkspace} from './contractor-workspace.mjs';
import {assignLongTerm} from './long-term-dispatch.mjs';
const worker={id:'a'.repeat(64),role:'contractor'};

test('workspace exposes assigned leads, projects, own tasks and quotations without private history',async()=>{
  let args;
  const data={notes:'Instructions',customerQuotation:{status:'pending',note:'Quote note',lineItems:[{title:'Labour',amountCents:5000}],totalCents:5000,patch:{secret:'not shared'}},assignmentEmail:{id:'private'},decisionEmails:{private:true},adminWorkflow:{stage:'project',projectName:'Admin project',tasks:[{id:'own',contractorId:worker.id,title:'Own task'},{id:'other',contractorId:'someone-else',title:'Private task'}]}};
  const {records}=await contractorWorkspace({execute:async(sql,values)=>{assert.match(sql,/COALESCE\(b.contractor_id,b.assigned_contractor_id\)=\?/);args=values;return [[
    {id:1,status:'searching',assigned_contractor_id:worker.id,details:{serviceTitle:'Assigned lead'}},
    {id:2,status:'completed',contractor_id:worker.id,details:data},
    {id:3,assigned_contractor_id:'someone-else',details:data},
    {id:4,assigned_contractor_id:worker.id,details:{customerDeleted:true}},
    {id:5,contractor_id:'someone-else',assigned_contractor_id:worker.id,details:data},
  ]] }},worker);
  assert.deepEqual(args,[worker.id]);assert.equal(records.length,2);
  assert.equal(records[0].stage,'lead');assert.equal(records[1].stage,'project');
  assert.equal(records[1].quotation.status,'pending');assert.equal(records[1].tasks.length,1);assert.equal(records[1].tasks[0].id,'own');
  const json=JSON.stringify(records);assert.ok(!json.includes('Private task'));assert.ok(!json.includes('decisionEmails'));assert.ok(!json.includes('secret'));assert.ok(!json.includes('assignmentEmail'));
});
test('customer cannot read contractor workspace',async()=>{
  await assert.rejects(contractorWorkspace({execute:async()=>assert.fail('No query allowed')},{id:worker.id,role:'customer'}),{status:403});
});
for(const status of ['pending','rejected'])for(const bookingStatus of ['searching','completed','cancelled'])test('admin can assign '+bookingStatus+' lead with '+status+' quotation',async()=>{
  let saved;
  const row={id:1,version:0,status:bookingStatus,contractor_id:null,assigned_contractor_id:null,details:{customerQuotation:{status}}};
  const c={beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>{},release:()=>{},execute:async(sql,args)=>{
    if(sql.startsWith('SELECT * FROM bookings'))return [[row]];
    if(sql.startsWith('SELECT id FROM users'))return [[{id:worker.id}]];
    if(sql.startsWith('DELETE'))return [{affectedRows:0}];
    if(sql.startsWith('UPDATE')){saved=JSON.parse(args[0]);return [{affectedRows:1}];}
    throw Error(sql);
  }};
  await assignLongTerm({getConnection:async()=>c},1,{action:'assign',contractorId:worker.id});
  assert.equal(saved.customerQuotation.status,status);
});

