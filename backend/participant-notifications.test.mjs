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
  assert.equal(contractor.length,1);
  assert.equal(contractor[0].path,'/job-details/7');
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
  assert.ok(calls.some(([sql,args])=>sql.includes('(contractor_id=? OR assigned_contractor_id=?)')&&args.every(id=>id==='contractor-a')));
  await assert.rejects(participantNotifications({method:'GET',user:{role:'admin'},run}),{status:403});
});
