import test from 'node:test';
import assert from 'node:assert/strict';
import {createDecisionEmails} from './decision-emails.mjs';
import {createBookingMailer} from './booking-emails.mjs';
test('admin receives both quotation decisions and assignment decisions once per revision',async()=>{
  const receipts=new Map(),sent=[];
  const db={execute:async(sql,args)=>{
    if(sql.startsWith('SELECT'))return [[{details:{serviceTitle:'Invented cleaning',customerQuotation:{id:'q1',number:1},assignmentEmail:{id:'a1'}}}]];
    if(sql.includes('IS NULL')){const key=args[0];assert.match(key,/^\$\.decisionEmails\."[a-f0-9]{64}"$/);if(receipts.has(key))return [{affectedRows:0}];receipts.set(key,'pending');return [{affectedRows:1}];}
    receipts.set(args[0],args[1]);return [{affectedRows:1}];
  }};
  const hook=createDecisionEmails(db,async data=>sent.push(data));
  for(const status of ['approved','rejected']){await hook('/api/bookings/7/quotation',{}, {status});await hook('/api/bookings/7/quotation',{}, {status});}
  await hook('/api/bookings/7',{action:'accept'},{status:'accepted'});
  await hook('/api/bookings/7',{action:'decline'},{declined:true});
  await hook('/api/bookings/7',{action:'decline'},{declined:true});
  await hook('/api/bookings/7',{action:'accept'},{status:'searching'});
  assert.deepEqual(sent.map(item=>item.decision),['approved','rejected','accepted','rejected']);
  assert.ok([...receipts.values()].every(status=>status==='sent'));
});
test('admin mail uses configured inbox, escapes service name and carries no contact phone',async()=>{
  let message;
  const mailer=createBookingMailer({sendMail:async value=>{message=value;return {accepted:['admin@example.test']};}},'sender@example.test','admin@example.test');
  await mailer.decision({bookingId:7,service:'Example <script>',kind:'quotation',decision:'approved',number:2});
  assert.equal(message.to,'admin@example.test');
  assert.match(message.subject,/Quotation 2 approved/);
  assert.doesNotMatch(message.html,/<script>/);
  assert.doesNotMatch(message.text,/phone/i);
});


test('admin decision email identifies customer, contractor, project and itemized quotation',async()=>{
  let message;
  const mailer=createBookingMailer({sendMail:async value=>{message=value;return {accepted:['admin@example.test']};}},'sender@example.test','admin@example.test');
  await mailer.decision({bookingId:7,service:'Example cleaning',kind:'assignment',decision:'accepted',customer:{name:'Sample Customer',email:'customer@example.test',phone:'+1 202 555 0100'},contractor:{name:'Sample Contractor',email:'worker@example.test',phone:'+1 202 555 0101'},snapshot:{estimatedBudgetCents:12000,purpose:'Example job',property:{address:'123 Invented Street'},quotationLineItems:[{name:'Example work',priceCents:12000}]}});
  for(const value of ['Sample Customer','customer@example.test','Sample Contractor','worker@example.test','123 Invented Street','Example work','CAD 120.00'])assert.ok(message.text.includes(value));
});
