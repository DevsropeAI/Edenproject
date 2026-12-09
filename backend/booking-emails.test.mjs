import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bookingEmail,quotationSnapshot,createBookingMailer} from './booking-emails.mjs';
import {createAssignmentEmails} from './assignment-emails.mjs';

const details={service:'snow',serviceTitle:'Snow Removal',bookingType:'long_term',pricingMode:'customer_budget',estimatedBudgetCents:25000,
  contactName:'Example Customer',contactPhone:'+1 202 555 0147',purpose:'Clear the driveway',projectStatus:'Ready to hire',startTimeframe:'Within a week',
  scheduledDate:'2026-12-10',notes:'Use the side gate',additionalComments:'Example private comment',
  property:{name:'Example home',address:'123 Example Street',type:'House',size:'Large',notes:'Example instructions',measurements:{driveway:'large',frontYard:true,frontYardSize:'40 sq ft',backyard:false,walkway:'long'},pin:{latitude:31.5,longitude:74.3},photo:'private-photo'},messages:[{text:'Private conversation'}]};
const appUrl='https://187-127-253-245.sslip.io/';
test('quotation includes unchanged details as well as updated amounts and instructions',()=>{
  for(const patch of [{},{estimatedBudgetCents:31000,notes:'New instructions'}]){
    const snapshot=quotationSnapshot(details,patch);
    const email=bookingEmail({kind:'quotation',bookingId:58,number:2,note:'Please review',snapshot,appUrl});
    for(const value of ['Example Customer','123 Example Street','Clear the driveway','Example instructions','40 sq ft','2026-12-10','Please review'])assert.ok(email.text.includes(value),value);
    assert.ok(email.text.includes(patch.notes??details.notes));
    assert.ok(email.text.includes(patch.estimatedBudgetCents?'310.00':'250.00'));
    assert.ok(!email.text.includes('https://'));assert.ok(!email.html.includes('<a '));
    assert.ok(email.text.includes('APPROVE OR REJECT'));
    assert.ok(!email.text.includes('Private conversation'));assert.equal(snapshot.property.photo,undefined);
  }
});
test('email HTML escapes submitted text and contractor content respects pre-acceptance privacy',()=>{
  const snapshot=quotationSnapshot({...details,purpose:'<script>bad()</script>'});
  const quotation=bookingEmail({kind:'quotation',bookingId:1,number:1,snapshot,appUrl});
  assert.ok(quotation.html.includes('&lt;script&gt;'));assert.ok(!quotation.html.includes('<script>'));
  const assignment=bookingEmail({kind:'assignment',bookingId:58,snapshot,appUrl});
  for(const value of [details.contactName,details.contactPhone,details.additionalComments,'private-photo'])assert.ok(!assignment.text.includes(value),value);
  assert.ok(assignment.text.includes('123 Example Street'));assert.ok(!assignment.html.includes('<a '));
  assert.ok(assignment.text.includes('ACCEPT OR DECLINE'));assert.deepEqual(assignment.attachments,[]);
});
test('mail transport receives complete messages and reports recipient rejection',async()=>{
  const sent=[];
  const mailer=createBookingMailer({sendMail:async message=>{sent.push(message);return {accepted:['test@example.test'],rejected:[]};}},'sender@example.test',appUrl);
  await mailer.quotation('test@example.test',{bookingId:58,number:1,snapshot:quotationSnapshot(details)});
  await mailer.assignment('worker@example.test',{bookingId:58,snapshot:quotationSnapshot(details)});
  assert.equal(sent.length,2);assert.equal(sent[0].to,'test@example.test');assert.ok(sent[0].html.includes('Snow Removal'));assert.equal(sent[1].to,'worker@example.test');
  const rejecting=createBookingMailer({sendMail:async()=>({accepted:[],rejected:['test@example.test']})},'sender@example.test',appUrl);
  await assert.rejects(rejecting.quotation('test@example.test',{bookingId:1,number:1,snapshot:quotationSnapshot(details)}));
});
test('assignment delivery records success or failure against the current assignment only',async()=>{
  const row={status:'searching',assigned_contractor_id:'worker',email:'worker@example.test',details:{...details,assignmentEmail:{id:'assignment-1',contractorId:'worker',status:'pending'}}};
  const writes=[];
  const db={execute:async(sql,args)=>{
    if(sql.startsWith('SELECT'))return [[row]];
    writes.push(args);assert.ok(sql.includes('$.assignmentEmail.id'));row.details.assignmentEmail.status=args[0];return [{affectedRows:1}];
  }};
  const success=createAssignmentEmails(db,async(email,data)=>{assert.equal(email,row.email);assert.equal(data.snapshot.serviceTitle,'Snow Removal');});
  assert.equal(await success.send(58),'sent');
  assert.equal(await createAssignmentEmails(db,async()=>{throw Error('Provider failed');}).send(58),'failed');
  assert.equal(await createAssignmentEmails(db).send(58),'unavailable');
  row.assigned_contractor_id='different-worker';
  assert.equal(await success.send(58),'superseded');assert.equal(writes.length,3);
});


test('itemized quotation email contains each service price and the exact total',()=>{
  const snapshot={...quotationSnapshot(details,{estimatedBudgetCents:12600}),quotationLineItems:[{name:'Example main service',priceCents:10001},{name:'Example additional work',priceCents:2599}]};
  const email=bookingEmail({kind:'quotation',bookingId:58,number:3,snapshot});
  for(const value of ['Example main service','Example additional work','CAD 100.01','CAD 25.99','Quotation total: CAD 126.00'])assert.ok(email.text.includes(value),value);
  assert.doesNotMatch(email.text,/Driveway:|Service arrangement:/);
});
