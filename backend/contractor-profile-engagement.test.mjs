import test from 'node:test';
import assert from 'node:assert/strict';
import {createContractorProfileEngagement} from './contractor-profile-engagement.mjs';

test('disabled engagement does not access database',async()=>{
  const service=createContractorProfileEngagement({
    db:{getConnection(){throw Error('Unexpected database access');}}
  });
  await assert.rejects(
    service.submitMessage('test',{}),
    error=>error.status===503
  );
});

test('invalid customer submissions are rejected before database access',async()=>{
  const service=createContractorProfileEngagement({
    enabled:true,
    db:{getConnection(){throw Error('Unexpected database access');}}
  });
  await assert.rejects(
    service.submitMessage('test',{name:'Customer',email:'invalid',message:'Hello'}),
    error=>error.status===400
  );
  await assert.rejects(
    service.submitReview('test',{name:'Customer',email:'customer@example.com',message:'Review',rating:6}),
    error=>error.status===400
  );
  await assert.rejects(
    service.submitReview('test',{name:'Customer',email:'customer@example.com',message:'Review',rating:5,completionDate:'2026-02-30'}),
    error=>error.status===400
  );
});

test('invalid moderation decision cannot write to database',async()=>{
  const service=createContractorProfileEngagement({
    enabled:true,
    db:{getConnection(){throw Error('Unexpected database access');}}
  });
  await assert.rejects(
    service.moderateReview('a'.repeat(64),'11111111-1111-4111-8111-111111111111','invalid'),
    error=>error.status===400
  );
});