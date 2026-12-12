import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCustomerQuotations} from './customer-quotations.mjs';
import {assignLongTerm} from './long-term-dispatch.mjs';
import {marketplace} from './marketplace.mjs';

function fixture(send) {
  const row={id:1,version:0,status:'searching',customer_id:'customer',contractor_id:null,assigned_contractor_id:null,dispatch_status:'pending_admin',details:{pricingMode:'customer_budget',estimatedBudgetCents:10000,notes:'Original',property:{name:'Test home',address:'Test address'},service:'snow',messages:[{text:'Keep chat'}]}};
  let snapshot;
  const execute=async(sql,args=[])=>{
    if(sql.includes('FROM bookings'))return [[sql.includes('AND customer_id')&&args[1]!==row.customer_id?undefined:structuredClone(row)].filter(Boolean)];
    if(sql.includes('FROM users'))return [[{id:args[0]}]];
    if(sql.startsWith('DELETE FROM declined_jobs'))return [{}];
    if(sql.startsWith('UPDATE bookings SET details=?')){
      row.details=JSON.parse(args[0]);row.version++;
      if(sql.includes("dispatch_status='assigned'")){row.dispatch_status='assigned';row.assigned_contractor_id=args[1];}
      return [{affectedRows:1}];
    }
    if(sql.startsWith('UPDATE bookings SET details=JSON_SET')){row.details.customerQuotation.emailStatus=args[0];return [{affectedRows:1}];}
    assert.fail(sql);
  };
  const c={execute,beginTransaction:async()=>{snapshot=structuredClone(row);},commit:async()=>{},rollback:async()=>Object.assign(row,snapshot),release(){}};
  const db={getConnection:async()=>c,execute};
  return {row,db,quotes:createCustomerQuotations(db,send)};
}
test('quotation is pending until owner approves; unchanged quotations remain optional',async()=>{
  const f=fixture();
  const result=await f.quotes.propose(1,{version:0,patch:{estimatedBudgetCents:22000,notes:'Proposed'}});
  assert.equal(result.emailStatus,'unavailable');assert.equal(f.row.details.notes,'Original');
  await assignLongTerm(f.db,1,{action:'assign',contractorId:'a'.repeat(64)});assert.equal(f.row.details.customerQuotation.status,'pending');
  await assert.rejects(f.quotes.review({id:'other',role:'customer'},1,{revisionId:result.revisionId,decision:'approve'}),{status:404});
  await f.quotes.review({id:'customer',role:'customer'},1,{revisionId:result.revisionId,decision:'approve'});
  assert.equal(f.row.details.estimatedBudgetCents,22000);assert.equal(f.row.details.notes,'Proposed');assert.deepEqual(f.row.details.messages,[{text:'Keep chat'}]);
  assert.equal(f.row.dispatch_status,'assigned');
  const optional=fixture();await assignLongTerm(optional.db,1,{action:'assign',contractorId:'a'.repeat(64)});
  assert.equal(optional.row.dispatch_status,'assigned');
});
test('rejection preserves details and a later quotation supersedes the earlier decision',async()=>{
  const f=fixture();const first=await f.quotes.propose(1,{version:0,patch:{notes:'Proposed'}});
  await f.quotes.review({id:'customer',role:'customer'},1,{revisionId:first.revisionId,decision:'reject'});
  assert.equal(f.row.details.notes,'Original');assert.equal(f.row.details.customerQuotation.status,'rejected');
  await assignLongTerm(f.db,1,{action:'assign',contractorId:'a'.repeat(64)});assert.equal(f.row.details.customerQuotation.status,'rejected');
  const second=await f.quotes.propose(1,{version:f.row.version,patch:{notes:'Revised'}});
  await assert.rejects(f.quotes.review({id:'customer',role:'customer'},1,{revisionId:first.revisionId,decision:'approve'}),{status:409});
  await f.quotes.review({id:'customer',role:'customer'},1,{revisionId:second.revisionId,decision:'approve'});
  assert.equal(f.row.details.notes,'Revised');
});
test('failed email keeps dashboard quotation and resend can recover',async()=>{
  let fail=true;
  const f=fixture(async()=>{if(fail)throw Error('Provider unavailable');});
  const result=await f.quotes.propose(1,{version:0,patch:{},quotationNote:'Review this request'});
  assert.equal(result.emailStatus,'failed');assert.equal(f.row.details.customerQuotation.status,'pending');
  fail=false;assert.equal((await f.quotes.resend(1)).emailStatus,'sent');
});
test('contractors cannot review quotations or see any unassigned requests',async()=>{
  const f=fixture();await assert.rejects(f.quotes.review({id:'worker',role:'contractor'},1,{decision:'approve'}),{status:403});
  const worker={id:'worker',role:'contractor'};
  const rows=['one_time','long_term'].map((bookingType,i)=>({...f.row,id:i+1,details:{...f.row.details,bookingType}}));
  assert.deepEqual(await marketplace({method:'GET',path:'/api/bookings',user:worker,run:async()=>rows}),[]);
  await assert.rejects(marketplace({method:'POST',path:'/api/bookings/1',user:worker,read:async()=>({action:'accept'}),first:async()=>rows[0],run:async()=>assert.fail('Unassigned acceptance must not write')}),{status:404});
  const assigned={...rows[0],dispatch_status:'assigned',assigned_contractor_id:worker.id,
    details:{...rows[0].details,customerQuotation:{id:'private',status:'pending',patch:{contactPhone:'+1 202 555 0147'}},quotationHistory:[{id:'private-history'}]}};
  const [offer]=await marketplace({method:'GET',path:'/api/bookings',user:worker,run:async()=>[assigned]});
  assert.equal(offer.customerQuotation,undefined);assert.equal(offer.quotationHistory,undefined);
});


test('itemized quotations total integer cents and apply only after customer approval',async()=>{
  const delivered=[];const f=fixture(async(_,email)=>delivered.push(email));
  const items=[{name:'Example main service',priceCents:10001},{name:'Example additional work',priceCents:2599}];
  await f.quotes.propose(1,{version:0,lineItems:items,quotationNote:'Example quotation'});
  assert.equal(f.row.details.estimatedBudgetCents,10000);
  assert.equal(f.row.details.customerQuotation.totalCents,12600);
  assert.deepEqual(delivered[0].snapshot.quotationLineItems,items);
  const revisionId=f.row.details.customerQuotation.id;
  await f.quotes.review({id:'customer',role:'customer'},1,{revisionId,decision:'approve'});
  assert.equal(f.row.details.estimatedBudgetCents,12600);
  assert.deepEqual(f.row.details.quotationLineItems,items);
  assert.deepEqual(f.row.details.messages,[{text:'Keep chat'}]);
  assert.equal(f.row.details.notes,'Original');
  const bad=fixture();
  for(const lineItems of [[],[{name:' ',priceCents:100}],[{name:'Test',priceCents:0}],[{name:'Test',priceCents:1.2}],[{name:'Test',priceCents:100000000},{name:'More',priceCents:1}]])
    await assert.rejects(bad.quotes.propose(1,{version:0,lineItems}),{status:400});
});

test('admin can issue an estimate on an already completed workflow record without reopening its booking',async()=>{
  const f=fixture();f.row.status='completed';await f.quotes.propose(1,{version:0,lineItems:[{name:'Additional work',priceCents:12000}]});
  assert.equal(f.row.status,'completed');assert.equal(f.row.details.customerQuotation.status,'pending');assert.equal(f.row.details.customerQuotation.totalCents,12000);
});
