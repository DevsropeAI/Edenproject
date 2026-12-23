import test from 'node:test';
import assert from 'node:assert/strict';
import {createContractorProfileEngagement} from './contractor-profile-engagement.mjs';

test('global inbox counts unread messages and pending reviews',async()=>{
  const db={
    execute:async(sql)=>{
      if(sql.includes('contractor_profile_messages')){
        return [[{n:7}]];
      }
      if(sql.includes('contractor_profile_review_submissions')){
        return [[{n:3}]];
      }
      throw Error('Unexpected query');
    }
  };

  const service=createContractorProfileEngagement({db,enabled:true});
  assert.deepEqual(await service.adminCounts(),{Messages:7,Reviews:3});
});

test('global inbox filters by contractor and pending status',async()=>{
  const calls=[];
  const contractorId='a'.repeat(64);

  const db={
    execute:async(sql,args)=>{
      calls.push({sql,args});
      if(sql.startsWith('SELECT COUNT')){
        return [[{n:1}]];
      }
      return [[{
        id:'review-id',
        contractorId,
        contractorName:'Example contractor',
        status:'pending'
      }]];
    }
  };

  const service=createContractorProfileEngagement({db,enabled:true});
  const result=await service.adminInbox('reviews',{
    contractorId,
    status:'pending',
    limit:20
  });

  assert.equal(result.total,1);
  assert.equal(result.items[0].contractorId,contractorId);
  assert.equal(result.hasMore,false);
  assert.ok(calls[1].sql.includes('m.moderation_status=?'));
  assert.deepEqual(calls[1].args,[contractorId,'pending']);
});

test('global inbox search remains parameterized',async()=>{
  const calls=[];
  const db={
    execute:async(sql,args)=>{
      calls.push({sql,args});
      return sql.startsWith('SELECT COUNT')?[[{n:0}]]:[[]];
    }
  };

  const service=createContractorProfileEngagement({db,enabled:true});
  const search="' OR 1=1 --";

  await service.adminInbox('messages',{search});

  assert.ok(!calls[0].sql.includes(search));
  assert.equal(calls[0].args.length,4);
  assert.ok(calls[0].args.every(value=>value===search));
});

test('disabled inbox rejects requests',async()=>{
  const service=createContractorProfileEngagement({db:{},enabled:false});
  await assert.rejects(service.adminCounts(),error=>error.status===503);
});

test('invalid inbox kind is rejected',async()=>{
  const service=createContractorProfileEngagement({db:{},enabled:true});
  await assert.rejects(service.adminInbox('invalid'),error=>error.status===400);
});