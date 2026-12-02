import assert from 'node:assert/strict';
import {test} from 'node:test';
import {bookingEditPatch} from '../admin/app/booking-edit-fields.mjs';
const original={pricingMode:'customer_budget',estimatedBudgetCents:10000,purpose:'Example purpose',notes:'Original notes',property:{name:'Example',address:'Example Street',type:'House',size:'Standard',notes:'',pin:{latitude:31,longitude:74},measurements:{driveway:'medium',walkway:'none',frontYard:false,backyard:false,frontYardSize:'',backyardSize:''}}};
test('admin form conversion uses exact cents and only changed fields',()=>{
  const form=new FormData();form.set('budget','123.45');form.set('purpose','New purpose');form.set('notes','Original notes');form.set('property.address','Updated address');form.set('latitude','31.5');form.set('longitude','74.25');
  assert.deepEqual(bookingEditPatch(form,original),{estimatedBudgetCents:12345,purpose:'New purpose',property:{address:'Updated address',pin:{latitude:31.5,longitude:74.25}}});
  form.set('budget','1.234');assert.throws(()=>bookingEditPatch(form,original));
});
test('admin form rejects incomplete/invalid pins and leaves historical prices alone',()=>{
  const form=new FormData();form.set('latitude','32');form.set('longitude','');assert.throws(()=>bookingEditPatch(form,original));
  form.set('longitude','999');assert.throws(()=>bookingEditPatch(form,original));
  form.delete('latitude');form.delete('longitude');form.set('budget','1.234');form.set('notes','New note');
  assert.deepEqual(bookingEditPatch(form,{...original,pricingMode:undefined}),{notes:'New note'});
});
