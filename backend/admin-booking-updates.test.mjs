import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Readable} from 'node:stream';
import {createAdminBookingUpdates} from './admin-booking-updates.mjs';
import {marketplace} from './marketplace.mjs';
import {createApi} from './server.mjs';
const worker={id:'worker',role:'contractor'};
const details={pricingMode:'customer_budget',bookingType:'one_time',service:'snow',serviceTitle:'Snow Removal',estimatedBudgetCents:10000,contactName:'Example Customer',contactPhone:'+1 202-555-0147',purpose:'Example project',projectStatus:'Ready to hire',startTimeframe:'Flexible',notes:'Original notes',additionalComments:'Example comment',date:'2026-12-01T12:00:00Z',scheduledDate:'2026-12-01',property:{id:1,name:'Example home',address:'Example Street, Example City',notes:'Original gate',type:'House',size:'Standard',pin:{latitude:31,longitude:74},measurements:{driveway:'medium',walkway:'none',frontYard:false,backyard:false}},messages:[],total:null};
function fixture(overrides={}){
  let row={id:1,version:2,status:'accepted',customer_id:'owner',contractor_id:worker.id,dispatch_status:'assigned',assigned_contractor_id:worker.id,details:structuredClone(details),...overrides};
  const writes=[];
  const db={getConnection:async()=>{
    let next=structuredClone(row);
    return {beginTransaction:async()=>{},commit:async()=>{row=next;},rollback:async()=>{},release(){},execute:async(sql,args)=>{
      if(sql.startsWith('SELECT * FROM bookings'))return [[structuredClone(next)]];
      if(sql.startsWith('SELECT id,title'))return [[{id:'custom',title:'Example service'}]];
      if(sql.startsWith('UPDATE bookings')){
        assert.equal(args.at(-1),next.version);assert.equal(args.at(-2),next.id);
        next.details=JSON.parse(args[0]);next.version++;
        if(args.length===6){next.status=args[1];next.contractor_id=args[2];next.dispatch_status=args[3];if(sql.includes('assigned_contractor_id=NULL'))next.assigned_contractor_id=null;}
        writes.push(sql);return [{affectedRows:1}];
      }
      if(sql.startsWith('DELETE FROM booking_locations')){writes.push(sql);return [{affectedRows:1}];}
      assert.fail('Unexpected write/query: '+sql);
    }};
  }};
  const list=async user=>(await marketplace({method:'GET',path:'/api/bookings',user,run:async()=>[structuredClone(row)]}));
  return {db,updates:createAdminBookingUpdates(db),writes,list,get row(){return row;},progress(status){row.status=status;row.version++;row.details.messages.push({text:'Example message during review',contractor:true});row.details.before='example-before';}};
}
test('unaccepted edits apply immediately for both job types and never edit saved property or route',async()=>{
  for(const type of ['one_time','long_term']){
    const f=fixture({status:'searching',contractor_id:null,dispatch_status:type==='long_term'?'pending_admin':'open',details:{...structuredClone(details),bookingType:type}});
    const result=await f.updates.edit(1,{version:2,patch:{notes:'Updated instructions',estimatedBudgetCents:12345,property:{notes:'Updated gate',measurements:{driveway:'large'}}}});
    assert.equal(result.status,'applied');assert.equal(f.row.details.estimatedBudgetCents,12345);assert.equal(f.row.details.propertyOverrides.notes,'Updated gate');assert.equal(f.row.details.property.id,1);assert.equal(f.row.dispatch_status,type==='long_term'?'pending_admin':'open');assert.equal(f.row.details.total,null);
    assert.ok(f.writes.every(sql=>sql.startsWith('UPDATE bookings')));
  }
});
test('accepted jobs retain agreed details and expose the pending proposal only to their contractor',async()=>{
  const f=fixture();await f.updates.edit(1,{version:2,patch:{estimatedBudgetCents:20000,notes:'Proposed instructions'}});
  assert.equal(f.row.details.estimatedBudgetCents,10000);assert.equal(f.row.details.notes,'Original notes');
  const [assigned]=await f.list(worker);assert.equal(assigned.adminUpdate.patch.estimatedBudgetCents,20000);assert.equal(assigned.adminUpdate.contractorId,undefined);
  const [customer]=await f.list({id:'owner',role:'customer'});assert.equal(customer.adminUpdate,undefined);assert.equal(customer.notes,'Original notes');assert.equal(customer.adminUpdateHistory,undefined);
  assert.deepEqual(await f.list({id:'other',role:'contractor'}),[]);
});
test('approval merges the proposal into the latest progress without overwriting messages/evidence or totals',async()=>{
  const f=fixture();const result=await f.updates.edit(1,{version:2,patch:{estimatedBudgetCents:22000,notes:'Approved instructions',property:{notes:'New gate'}}});
  f.progress('working');
  await f.updates.review(worker,1,{revisionId:result.revisionId,decision:'approve'});
  assert.equal(f.row.status,'working');assert.equal(f.row.contractor_id,worker.id);assert.equal(f.row.details.before,'example-before');assert.equal(f.row.details.messages.length,1);assert.equal(f.row.details.estimatedBudgetCents,22000);assert.equal(f.row.details.property.notes,'New gate');assert.equal(f.row.details.adminUpdate.status,'approved');assert.equal(f.row.details.adminUpdate.patch,undefined);assert.equal(f.row.details.total,null);
  await assert.rejects(f.updates.review(worker,1,{revisionId:result.revisionId,decision:'approve'}),{status:409});
});
test('rejection publishes updated terms, removes the contractor and returns each type to its proper queue',async()=>{
  for(const type of ['one_time','long_term']){
    const f=fixture({details:{...structuredClone(details),bookingType:type}});
    const update=await f.updates.edit(1,{version:2,patch:{estimatedBudgetCents:33000}});
    f.progress('enRoute');await f.updates.review(worker,1,{revisionId:update.revisionId,decision:'reject'});
    assert.equal(f.row.status,'searching');assert.equal(f.row.contractor_id,null);assert.equal(f.row.dispatch_status,type==='long_term'?'pending_admin':'open');assert.equal(f.row.details.estimatedBudgetCents,33000);assert.equal(f.row.details.adminUpdate.status,'rejected');assert.ok(f.row.details.releasedBy.includes(worker.id));assert.equal(f.row.details.customerNotices.at(-1).status,'searching');assert.equal(f.row.details.before,null);assert.deepEqual(f.row.details.messages,[]);assert.equal((await f.list(worker)).length,0);assert.ok(f.writes.some(sql=>sql.startsWith('DELETE FROM booking_locations')));
  }
});
test('stale edits/reviews, unauthorized reviewers and finalized jobs are rejected',async()=>{
  const f=fixture();await assert.rejects(f.updates.edit(1,{version:1,patch:{notes:'stale'}}),{status:409});
  const first=await f.updates.edit(1,{version:2,patch:{notes:'first'}});
  const second=await f.updates.edit(1,{version:3,patch:{notes:'second'}});
  await assert.rejects(f.updates.review(worker,1,{revisionId:first.revisionId,decision:'approve'}),{status:409});
  await assert.rejects(f.updates.review({id:'other',role:'contractor'},1,{revisionId:second.revisionId,decision:'approve'}),{status:404});
  await assert.rejects(f.updates.review({id:'owner',role:'customer'},1,{revisionId:second.revisionId,decision:'approve'}),{status:403});
  for(const status of ['completed','cancelled'])await assert.rejects(fixture({status}).updates.edit(1,{version:2,patch:{notes:'edit'}}),{status:409});
  assert.equal(f.row.details.adminUpdateHistory[0].status,'superseded');
});
test('backend validates all editable fields and rejects lifecycle/payment/ownership writes',async()=>{
  for(const patch of [{service:'cleaning'},{status:'completed'},{total:1},{contractor_id:'other'},{bookingType:'long_term'},{estimatedBudgetCents:1.1},{estimatedBudgetCents:-1},{estimatedBudgetCents:100000001},{purpose:''},{purpose:'x'.repeat(501)},{contactName:'x'},{contactPhone:'abc'},{notes:'x'.repeat(2001)},{projectStatus:'invalid'},{startTimeframe:'invalid'},{referencePhoto:'not-image'},{property:{id:99}},{property:{pin:{latitude:999,longitude:1}}},{property:{measurements:'invalid'}},{property:{measurements:{driveway:'invalid'}}}]){
    const f=fixture();await assert.rejects(f.updates.edit(1,{version:2,patch}),{status:400});assert.equal(f.row.version,2);
  }
  const f=fixture({details:{...structuredClone(details),pricingMode:undefined,total:90.4}});
  await assert.rejects(f.updates.edit(1,{version:2,patch:{estimatedBudgetCents:20000}}),{status:409});
  const update=await f.updates.edit(1,{version:2,patch:{notes:'Description only'}});await f.updates.review(worker,1,{revisionId:update.revisionId,decision:'approve'});assert.equal(f.row.details.total,90.4);
});
test('before/after acceptance highlights are private per contractor and viewing does not approve changes',async()=>{
  for(const status of ['searching','accepted']){
    const f=fixture({status,contractor_id:status==='searching'?null:worker.id});
    const update=await f.updates.edit(1,{version:2,patch:{notes:'Updated description'}});
    assert.equal((await f.list(worker))[0].adminUpdateNotice.unread,true);
    assert.equal((await f.list(worker))[0].adminUpdateReads,undefined);
    const read=async(user,id=update.revisionId)=>marketplace({method:'POST',path:'/api/bookings/1',user,read:async()=>({action:'read-admin-update',revisionId:id}),first:async sql=>sql.startsWith('SELECT b.*')?structuredClone(f.row):undefined,run:async(sql,path,revision,bookingId,current)=>{
      assert.match(sql,/JSON_SET/);assert.doesNotMatch(sql,/version\s*=/);assert.equal(bookingId,1);assert.equal(current,update.revisionId);assert.equal(path,'$."adminUpdateReads"."'+user.id+'"');
      f.row.details.adminUpdateReads={...f.row.details.adminUpdateReads,[user.id]:revision};return {affectedRows:1};
    }});
    await read(worker);assert.equal((await f.list(worker))[0].adminUpdateNotice.unread,false);
    assert.equal(f.row.details.adminUpdate.status,status==='searching'?'applied':'pending');
    if(status==='accepted')assert.equal(f.row.details.notes,'Original notes');
    else assert.deepEqual(await f.list({id:'second',role:'contractor'}),[]);
    await assert.rejects(read({id:'owner',role:'customer'}),{status:404});
    const next=await f.updates.edit(1,{version:f.row.version,patch:{notes:'Newer revision'}});
    assert.notEqual(next.revisionId,update.revisionId);assert.equal((await f.list(worker))[0].adminUpdateNotice.unread,true);
    await assert.rejects(read(worker,update.revisionId),{status:409});
  }
});
test('one-time admin panel includes short jobs before/after acceptance and Orders still contains both types',async()=>{
  const rows=[{id:1,status:'searching',details:{...details,bookingType:'one_time'}},{id:2,status:'searching',dispatch_status:'pending_admin',details:{...details,bookingType:'long_term'}},{id:3,status:'accepted',contractor_id:worker.id,details:{...details,bookingType:'one_time'}},{id:4,status:'accepted',details:{...details,bookingType:'long_term'}}];
  rows.push({id:5,status:'searching',details:{...details,adminOneTimeReview:{reviewed:true}}});
  const api=createApi({adminKey:'test-admin',servicesPricing:true,db:{execute:async sql=>[sql.includes('FROM bookings')?(sql.includes("dispatch_status='pending_admin'")?[rows[1]]:rows):[]]}});
  const response=await new Promise(resolve=>api.emit('request',{method:'GET',url:'/api/admin/dashboard',headers:{authorization:'Bearer test-admin'},socket:{remoteAddress:'127.0.0.1'}},{setHeader(){},writeHead(status){this.status=status;return this;},end(value){resolve({status:this.status,body:JSON.parse(value)});}}));
  assert.equal(response.status,200);assert.deepEqual(response.body.OneTimeJobs.map(row=>row.id),['1','5']);assert.equal(response.body.Orders.length,1);assert.equal(response.body.Orders[0].id,'3');
});

test('one-time review without edits clears only the admin queue and is idempotent',async()=>{
  const f=fixture({status:'searching',contractor_id:null});
  await f.updates.completeReview(1,{version:2,patch:{}});
  assert.equal(f.row.details.adminOneTimeReview.reviewed,true);assert.equal(f.row.details.adminUpdate,undefined);
  assert.equal(f.row.status,'searching');assert.equal(f.row.contractor_id,null);assert.equal(f.row.dispatch_status,'assigned');assert.equal(f.row.details.estimatedBudgetCents,10000);
  const [offer]=await f.list(worker);assert.equal(offer.id,1);assert.equal(offer.adminOneTimeReview,undefined);
  await f.updates.completeReview(1,{version:2,patch:{}});assert.equal(f.row.version,3);assert.equal(f.writes.length,1);
});

test('review and edits save atomically; later Orders edits preserve review completion',async()=>{
  const f=fixture({status:'searching',contractor_id:null});
  const result=await f.updates.completeReview(1,{version:2,patch:{notes:'Reviewed instructions'}});
  assert.equal(result.proposalStatus,'applied');assert.equal(f.row.details.notes,'Reviewed instructions');assert.equal(f.row.details.adminOneTimeReview.reviewed,true);assert.equal(f.writes.length,1);
  await f.updates.edit(1,{version:3,patch:{notes:'Later Orders edit'}});
  assert.equal(f.row.details.adminOneTimeReview.reviewed,true);assert.equal(f.row.details.notes,'Later Orders edit');
});

test('approving admin review never approves an accepted contractor proposal',async()=>{
  const f=fixture();const result=await f.updates.completeReview(1,{version:2,patch:{estimatedBudgetCents:25000}});
  assert.equal(result.proposalStatus,'pending');assert.equal(f.row.details.estimatedBudgetCents,10000);assert.equal(f.row.details.adminUpdate.status,'pending');assert.equal(f.row.details.adminOneTimeReview.reviewed,true);
  await f.updates.review(worker,1,{revisionId:f.row.details.adminUpdate.id,decision:'approve'});
  assert.equal(f.row.details.estimatedBudgetCents,25000);assert.equal(f.row.details.adminOneTimeReview.reviewed,true);
});

test('review rejects stale, long-term and invalid edits; finalized jobs allow review only',async()=>{
  await assert.rejects(fixture().updates.completeReview(1,{version:1}),{status:409});
  await assert.rejects(fixture({details:{...details,bookingType:'long_term'}}).updates.completeReview(1,{version:2}),{status:409});
  await assert.rejects(fixture().updates.completeReview(1,{version:2,patch:[]}),{status:400});
  await assert.rejects(fixture().updates.completeReview(1,{version:2,patch:{service:'lawn'}}),{status:400});
  for(const status of ['completed','cancelled']){
    const f=fixture({status});await assert.rejects(f.updates.completeReview(1,{version:2,patch:{notes:'Invalid edit'}}),{status:409});
    await f.updates.completeReview(1,{version:2});assert.equal(f.row.status,status);assert.equal(f.row.details.adminOneTimeReview.reviewed,true);
  }
});
test('job progress remains allowed while review is pending; completion expires rather than applies the proposal',async()=>{
  const f=fixture();await f.updates.edit(1,{version:2,patch:{notes:'Proposed notes'}});
  async function action(user,status,next){
    let saved;
    const result=await marketplace({method:'POST',path:'/api/bookings/1',user,read:async()=>({action:'advance',status:next}),first:async sql=>sql.startsWith('SELECT b.*')?{...structuredClone(f.row),status,details:{...structuredClone(f.row.details),before:'photo',after:'photo'}}:undefined,run:async(sql,json)=>{saved=JSON.parse(json);return {affectedRows:1};}});
    return {result,saved};
  }
  const progress=await action(worker,'accepted','enRoute');assert.equal(progress.result.status,'enRoute');assert.equal(progress.saved.adminUpdate.status,'pending');assert.equal(progress.saved.notes,'Original notes');
  const completed=await action({id:'owner',role:'customer'},'submitted','completed');assert.equal(completed.saved.adminUpdate.status,'withdrawn');assert.equal(completed.saved.notes,'Original notes');
});
test('existing release/cancel actions resolve pending proposals without leaking them to the departing contractor',async()=>{
  for(const [action,status] of [['release','accepted'],['cancel','enRoute']]){
    const f=fixture();await f.updates.edit(1,{version:2,patch:{notes:'Next contractor instructions'}});let saved;
    const result=await marketplace({method:'POST',path:'/api/bookings/1',user:worker,read:async()=>({action}),first:async sql=>sql.startsWith('SELECT b.*')?{...structuredClone(f.row),status}:undefined,run:async(sql,json)=>{saved=JSON.parse(json);return {affectedRows:1};}});
    assert.equal(saved.notes,'Next contractor instructions');assert.equal(saved.adminUpdate.status,'rejected');assert.equal(result.adminUpdate,undefined);
  }
});
test('the admin edit endpoint rejects requests without the admin key',async()=>{
  const api=createApi({db:{execute:async()=>[[]]},adminKey:'test-admin'});
  for(const action of ['update','complete-review']){
  const response=await new Promise(resolve=>api.emit('request',{method:'POST',url:'/api/admin/orders/1/'+action,headers:{authorization:'Bearer wrong'},socket:{remoteAddress:'127.0.0.1'}},{setHeader(){},writeHead(status){this.status=status;return this;},end(value){resolve({status:this.status,body:JSON.parse(value)});}}));
  assert.equal(response.status,401);
  }
});
test('authenticated admin edit works through the API and customers cannot review updates',async()=>{
  async function post(api,path,body,token){
    const req=Readable.from([Buffer.from(JSON.stringify(body))]);Object.assign(req,{method:'POST',url:path,headers:{authorization:'Bearer '+token,'content-type':'application/json'},socket:{remoteAddress:'127.0.0.1'}});
    return new Promise(resolve=>api.emit('request',req,{setHeader(){},writeHead(status){this.status=status;return this;},end(value){resolve({status:this.status,body:JSON.parse(value)});}}));
  }
  const f=fixture({status:'searching',contractor_id:null});
  const api=createApi({db:{...f.db,execute:async sql=>sql.includes('FROM sessions')?[[{id:'owner',role:'customer'}]]:[[]]},adminKey:'test-admin'});
  const saved=await post(api,'/api/admin/orders/1/update',{version:2,patch:{notes:'API edit'}},'test-admin');assert.equal(saved.status,200);assert.equal(f.row.details.notes,'Original notes');assert.equal(f.row.details.customerQuotation.patch.notes,'API edit');
  const reviewed=await post(api,'/api/admin/orders/1/complete-review',{version:3,patch:{}},'test-admin');assert.equal(reviewed.status,200);assert.equal(f.row.details.customerQuotation.status,'pending');
  const forbidden=await post(api,'/api/bookings/1/admin-update',{revisionId:'test-revision',decision:'approve'},'test-session');assert.equal(forbidden.status,403);
});

test('quotations keep a request in its queue through refresh and edits until admin assignment',async()=>{
  const f=fixture({status:'searching',contractor_id:null,assigned_contractor_id:null});
  const db={...f.db,execute:async sql=>[sql.includes('FROM bookings')?[structuredClone(f.row)]:[]]};
  const api=createApi({db,adminKey:'example-admin'});
  const request=(method,path,body)=>{
    const req=Readable.from(body?[Buffer.from(JSON.stringify(body))]:[]);
    Object.assign(req,{method,url:path,headers:{authorization:'Bearer example-admin','content-type':'application/json'},socket:{remoteAddress:'127.0.0.1'}});
    return new Promise(resolve=>api.emit('request',req,{setHeader(){},writeHead(status){this.status=status;return this;},end(value){resolve({status:this.status,data:JSON.parse(value)});}}));
  };
  assert.equal((await request('GET','/api/admin/dashboard')).data.OneTimeJobs.length,1);
  const reviewed=await request('POST','/api/admin/orders/1/complete-review',{version:2,patch:{notes:'Reviewed request'}});
  assert.equal(reviewed.status,200);assert.equal(reviewed.data.status,'pending');
  for(let refresh=0;refresh<2;refresh++){
    const response=await request('GET','/api/admin/dashboard');assert.equal(response.status,200);assert.equal(response.data.OneTimeJobs.length,1);assert.equal(response.data.Orders.length,0);assert.equal(response.data.OneTimeJobs[0].request.customerQuotation.status,'pending');
  }
  await request('POST','/api/admin/orders/1/update',{version:3,patch:{notes:'Later Orders edit'}});
  f.row.assigned_contractor_id=worker.id; f.row.dispatch_status='assigned';
  const response=await request('GET','/api/admin/dashboard');assert.deepEqual(response.data.OneTimeJobs,[]);assert.equal(response.data.Orders[0].request.notes,'Original notes');assert.equal(response.data.Orders[0].request.customerQuotation.patch.notes,'Later Orders edit');
  assert.equal((await f.list(worker)).length,1);
});
