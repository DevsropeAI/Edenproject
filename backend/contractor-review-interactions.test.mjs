import test from 'node:test';
import assert from 'node:assert/strict';

import {
  setReviewLike,
  getReviewLikeState,
  validateReviewInteraction
} from './contractor-review-interactions.mjs';

import {
  version,
  runContractorReviewInteractionsMigration
} from './migrations/contractor-review-interactions.mjs';

const contractor='a'.repeat(64);
const user='b'.repeat(64);
const otherUser='c'.repeat(64);
const review='12345678-1234-1234-1234-123456789abc';

function database({published=true}={}){
  const likes=new Set();

  async function query(sql,...params){
    if(sql.includes('SELECT id FROM contractor_profile_reviews')){
      return published&&params[0]===contractor&&params[1]===review
        ?[{id:review}]:[];
    }

    if(sql.includes('INSERT INTO contractor_review_likes')){
      likes.add(params[2]);
      return [];
    }

    if(sql.includes('DELETE FROM contractor_review_likes')){
      likes.delete(params[2]);
      return [];
    }

    if(sql.includes('COUNT(*)')){
      return [{
        likeCount:likes.size,
        liked:likes.has(params[0])?1:0
      }];
    }

    throw Error('Unexpected SQL: '+sql);
  }

  return {query,likes};
}

test('customer can like a published review',async()=>{
  const {query}=database();
  assert.deepEqual(
    await setReviewLike(query,contractor,review,user,true),
    {success:true,liked:true,likeCount:1}
  );
});

test('duplicate like is idempotent',async()=>{
  const {query}=database();
  await setReviewLike(query,contractor,review,user,true);
  const result=await setReviewLike(query,contractor,review,user,true);
  assert.equal(result.likeCount,1);
});

test('unlike is idempotent',async()=>{
  const {query}=database();
  await setReviewLike(query,contractor,review,user,true);
  await setReviewLike(query,contractor,review,user,false);
  const result=await setReviewLike(query,contractor,review,user,false);
  assert.equal(result.likeCount,0);
  assert.equal(result.liked,false);
});

test('different accounts have independent likes',async()=>{
  const {query}=database();
  await setReviewLike(query,contractor,review,user,true);
  const result=await setReviewLike(query,contractor,review,otherUser,true);
  assert.equal(result.likeCount,2);
});

test('parallel duplicate operations remain unique in mock',async()=>{
  const {query,likes}=database();
  await Promise.all(
    Array.from({length:20},()=>
      setReviewLike(query,contractor,review,user,true)
    )
  );
  assert.equal(likes.size,1);
});

test('anonymous write is rejected',()=>{
  assert.throws(
    ()=>validateReviewInteraction(review,null,true),
    error=>error.status===401
  );
});

test('invalid review identifier is rejected',()=>{
  assert.throws(
    ()=>validateReviewInteraction('invalid',user,true),
    error=>error.status===400
  );
});

test('invalid liked value is rejected',()=>{
  assert.throws(
    ()=>validateReviewInteraction(review,user,'true'),
    error=>error.status===400
  );
});

test('unpublished review cannot be liked',async()=>{
  const {query}=database({published:false});
  await assert.rejects(
    setReviewLike(query,contractor,review,user,true),
    error=>error.status===404
  );
});

test('cross-contractor write is rejected',async()=>{
  const {query}=database();
  await assert.rejects(
    setReviewLike(query,'d'.repeat(64),review,user,true),
    error=>error.status===404
  );
});

test('authenticated viewer receives own like state',async()=>{
  const {query}=database();
  await setReviewLike(query,contractor,review,user,true);
  assert.deepEqual(
    await getReviewLikeState(query,contractor,review,user),
    {likeCount:1,liked:true}
  );
});

test('anonymous viewer receives count without account identity',async()=>{
  const {query}=database();
  await setReviewLike(query,contractor,review,user,true);
  assert.deepEqual(
    await getReviewLikeState(query,contractor,review),
    {likeCount:1,liked:false}
  );
});

test('migration requires protected connection',async()=>{
  await assert.rejects(
    runContractorReviewInteractionsMigration(null),
    /backup-protected/
  );
});

test('migration defines composite uniqueness and photo ownership',async()=>{
  const statements=[];
  const connection={
    query:async sql=>statements.push(sql),
    execute:async(sql,params)=>statements.push({sql,params})
  };

  await runContractorReviewInteractionsMigration(null,{connection});

  assert.match(
    statements[0],
    /PRIMARY KEY \(contractor_id,review_id,user_id\)/
  );

  assert.match(
    statements[1],
    /REFERENCES contractor_profile_review_submissions/
  );

  assert.deepEqual(statements[2].params,[version]);
});