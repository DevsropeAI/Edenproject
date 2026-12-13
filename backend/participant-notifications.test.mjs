import test from 'node:test';
import assert from 'node:assert/strict';
import {participantEvents,participantNotifications} from './participant-notifications.mjs';
const row={id:7,assigned_at:'2026-12-09T10:00:00Z',assigned_contractor_id:'contractor-a',details:{serviceTitle:'Bathroom remodeling',contactPhone:'invented-private-phone',property:{address:'Invented private address'},customerQuotation:{id:'q1',number:2,status:'pending',createdAt:'2026-12-09T09:00:00Z'},assignmentEmail:{id:'a1'},customerNotices:[{version:4,status:'accepted',at:'2026-12-09T10:30:00Z'}]}};
test('quotation and assignment notices identify the service and contain no personal details',()=>{
  const items=participantEvents([row],'customer');
  assert.equal(items.length,3);
  assert.equal(items.find(item=>item.category==='quotations').path,'/quotations/7');
  assert.ok(items.every(item=>item.service==='Bathroom remodeling'));
  assert.doesNotMatch(JSON.stringify(items),/invented-private/);
  const contractor=participantEvents([row],'contractor');
  assert.equal(contractor.length,2);
  assert.equal(contractor[0].path,'/contractor-work/7');
  assert.equal(participantEvents([{...row,assigned_contractor_id:null}],'contractor').length,0);
});
test('inbox is scoped to account and role; read acknowledgements preserve unrelated preferences',async()=>{
  let preferences={requestLocation:{address:'Invented existing address'},inboxReads:{}};
  const calls=[];
  const run=async(sql,...args)=>{
    calls.push([sql,args]);
    if(sql.startsWith('SELECT id'))return [row];
    if(sql.startsWith('SELECT details'))return [{details:preferences}];
    if(sql.startsWith('INSERT INTO preferences')){preferences={...preferences,...JSON.parse(args[1])};return {affectedRows:1};}
    throw Error('Unexpected query');
  };
  const user={id:'owner-a',role:'customer'};
  const get=()=>participantNotifications({method:'GET',user,run});
  assert.equal((await get()).unread,3);
  await participantNotifications({method:'POST',user,run,read:async()=>({ids:['quote:q1']})});
  assert.equal((await get()).unread,2);
  assert.ok(preferences.requestLocation);
  await assert.rejects(participantNotifications({method:'POST',user,run,read:async()=>({ids:['quote:another-owner']})}),{status:400});
  await participantNotifications({method:'GET',user:{id:'contractor-a',role:'contractor'},run});
  assert.ok(calls.some(([sql,args])=>sql.includes('COALESCE(contractor_id,assigned_contractor_id)=?')&&args.every(id=>id==='contractor-a')));
  await assert.rejects(participantNotifications({method:'GET',user:{role:'admin'},run}),{status:403});
});

test('contractor event history deduplicates assignments and excludes other assignees',()=>{
 const sample=structuredClone(row);sample.details.contractorEvents=[{id:'assignment:a1',contractorId:'contractor-a',category:'jobs',title:'New lead assigned',message:'Lead assigned',createdAt:'2026-12-09T10:00:00Z'},{id:'workflow:1',contractorId:'contractor-a',category:'projects',title:'Lead converted to project',message:'Bathroom',createdAt:'2026-12-09T11:00:00Z'},{id:'task:t1:2',entityId:'t1',contractorId:'contractor-a',category:'schedules',title:'New task scheduled',message:'Measure space',createdAt:'2026-12-09T12:00:00Z'},{id:'task:t1:3',entityId:'t1',contractorId:'contractor-a',category:'schedules',title:'Schedule updated',message:'Measure space tomorrow',createdAt:'2026-12-09T13:00:00Z'},{id:'private',contractorId:'other',category:'tasks',title:'Private',createdAt:'2026-12-09T14:00:00Z'}];
 sample.details.adminWorkflow={stage:'project',convertedAt:'2026-12-09T11:00:00Z',tasks:[{id:'t1',contractorId:'contractor-a',updatedAt:'2026-12-09T13:00:00Z'}]};
 const result=participantEvents([sample],'contractor','contractor-a');
 assert.equal(result.filter(e=>e.id==='assignment:a1').length,1);assert.equal(result.filter(e=>e.category==='schedules').length,2);assert.equal(result.filter(e=>e.category==='projects').length,1);assert.ok(!JSON.stringify(result).includes('private'));assert.equal(result[0].title,'Schedule updated');
 assert.deepEqual(participantEvents([{...sample,contractor_id:'other'}],'contractor','contractor-a'),[]);
 assert.ok(!participantEvents([sample],'customer').some(e=>e.category==='schedules'));
});
