import test from 'node:test';
import assert from 'node:assert/strict';

import {
  requireReviewCustomer,
  customerReviewBody
} from './customer-review-auth.mjs';

const customer={
  id:'a'.repeat(64),
  name:'Real Customer',
  email:'customer@example.com',
  customer:1,
  contractor:0,
  blocked:0,
  role:'customer'
};

test('authenticated customer is permitted',()=>{
  assert.equal(requireReviewCustomer(customer),customer);
});

test('anonymous customer is rejected',()=>{
  assert.throws(
    ()=>requireReviewCustomer(null),
    error=>error.status===401
  );
});

for(const account of [
  {...customer,customer:0},
  {...customer,contractor:1},
  {...customer,blocked:1},
  {...customer,role:'team_member'},
  {...customer,role:'admin'}
]){
  test('unauthorized account is rejected',()=>{
    assert.throws(
      ()=>requireReviewCustomer(account),
      error=>error.status===403
    );
  });
}

test('client cannot spoof reviewer identity',()=>{
  const result=customerReviewBody(customer,{
    name:'Fake Name',
    email:'fake@example.com',
    contractor:0,
    customer:1,
    rating:5,
    message:'Excellent service',
    completionDate:'2026-01-01'
  });

  assert.equal(result.name,customer.name);
  assert.equal(result.email,customer.email);
  assert.equal(result.rating,5);
  assert.equal(result.message,'Excellent service');
  assert.equal(result.completionDate,'2026-01-01');
  assert.equal(result.contractor,undefined);
});

test('client cannot inject moderation or reply fields',()=>{
  const result=customerReviewBody(customer,{
    rating:5,
    message:'Review',
    published:true,
    businessReply:'Fake reply',
    status:'approved'
  });

  assert.equal(result.published,undefined);
  assert.equal(result.businessReply,undefined);
  assert.equal(result.status,undefined);
});