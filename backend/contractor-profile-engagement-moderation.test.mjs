import test from 'node:test';
import assert from 'node:assert/strict';
import {createContractorProfileEngagement} from './contractor-profile-engagement.mjs';
import {contractorShowcaseRoute} from './contractor-showcase-routes.mjs';

const owner='a'.repeat(64);
const other='b'.repeat(64);
const id='11111111-1111-4111-8111-111111111111';

test('customer reviews cannot be changed through legacy admin routes',async()=>{
  const service=createContractorProfileEngagement({
    enabled:true,
    db:{
      async execute(sql,args){
        assert.match(sql,/contractor_profile_review_submissions/);
        assert.deepEqual(args,[owner,id]);
        return [[{id}]];
      }
    }
  });
  for(const method of ['POST','DELETE']){
    await assert.rejects(contractorShowcaseRoute({
      showcase:{
        saveReview(){throw Error('Unexpected legacy write');},
        deleteReview(){throw Error('Unexpected legacy delete');}
      },
      engagement:service,
      path:`/api/admin/contractor-showcase/${owner}/reviews/${id}`,
      method,
      read:async()=>({published:true})
    }),error=>error.status===409);
  }
});

test('approval publishes review without copying private email',async()=>{
  const calls=[];
  const connection={
    async beginTransaction(){},
    async commit(){calls.push('commit');},
    async rollback(){calls.push('rollback');},
    release(){},
    async execute(sql,args){
      calls.push({sql,args});
      if(sql.includes('SELECT * FROM contractor_profile_review_submissions')){
        assert.deepEqual(args,[owner,id]);
        return [[{
          reviewer_name:'Customer',
          reviewer_email:'private@example.com',
          rating:5,
          message:'Excellent service'
        }]];
      }
      return [{affectedRows:1}];
    }
  };
  const service=createContractorProfileEngagement({
    enabled:true,
    db:{async getConnection(){return connection;}}
  });
  await service.moderateReview(owner,id,'approved');
  const publication=calls.find(call=>call.sql?.includes('INSERT INTO contractor_profile_reviews'));
  assert.ok(publication);
  assert.deepEqual(publication.args,[owner,id,'Customer',5,'Excellent service']);
  assert.ok(calls.includes('commit'));
});

test('moderation cannot access another contractor submission',async()=>{
  let rolledBack=false;
  const service=createContractorProfileEngagement({
    enabled:true,
    db:{
      async getConnection(){
        return {
          async beginTransaction(){},
          async commit(){throw Error('Unexpected commit');},
          async rollback(){rolledBack=true;},
          release(){},
          async execute(sql,args){
            assert.match(sql,/SELECT/);
            assert.deepEqual(args,[other,id]);
            return [[]];
          }
        };
      }
    }
  });
  await assert.rejects(
    service.moderateReview(other,id,'approved'),
    error=>error.status===404
  );
  assert.equal(rolledBack,true);
});

test('rejection removes public visibility',async()=>{
  const calls=[];
  const service=createContractorProfileEngagement({
    enabled:true,
    db:{
      async getConnection(){
        return {
          async beginTransaction(){},
          async commit(){},
          async rollback(){},
          release(){},
          async execute(sql,args){
            calls.push({sql,args});
            if(sql.includes('SELECT * FROM'))return [[{id}]];
            return [{affectedRows:1}];
          }
        };
      }
    }
  });
  await service.moderateReview(owner,id,'rejected');
  assert.ok(calls.some(call=>
    call.sql.includes('UPDATE contractor_profile_reviews SET published=0')&&
    call.args[0]===owner&&call.args[1]===id
  ));
});