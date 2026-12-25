import test from 'node:test';
import assert from 'node:assert/strict';

import {
  runContractorReviewPhotosMigration,
  version
} from './migrations/contractor-review-photos.mjs';

import {
  customerReviewBody
} from './customer-review-auth.mjs';

import {
  insertReviewPhotos,
  validateReviewPhotos
} from './contractor-review-photos.mjs';

test('photo migration has stable version',()=>{
  assert.equal(version,'033_contractor_review_photos');
});

test('migration is additive and linked to submission',async()=>{
  const statements=[];

  await runContractorReviewPhotosMigration({
    query:async sql=>statements.push(sql)
  });

  assert.equal(statements.length,1);
  assert.match(statements[0],/CREATE TABLE IF NOT EXISTS/);
  assert.match(statements[0],/MEDIUMBLOB NOT NULL/);
  assert.match(statements[0],/ON DELETE CASCADE/);
  assert.match(statements[0],/REFERENCES contractor_profile_review_submissions/);
  assert.doesNotMatch(statements[0],/\bDROP\b|\bTRUNCATE\b/);
});

const customer={
  id:'customer-id',
  customer:1,
  contractor:0,
  name:'Customer',
  email:'customer@example.com'
};

test('authenticated textual review ignores photo payload',()=>{
  const photos=['example'];
  const result=customerReviewBody(customer,{
    photos,
    name:'Fake identity',
    email:'fake@example.com',
    rating:5,
    message:'Review'
  });

  assert.equal(Object.hasOwn(result,'photos'),false);
  assert.equal(result.name,customer.name);
  assert.equal(result.email,customer.email);
});

test('review without photos remains compatible',()=>{
  const result=customerReviewBody(customer,{rating:5});
  assert.equal(Object.hasOwn(result,'photos'),false);
});

test('contractor cannot submit review photos',()=>{
  assert.throws(()=>customerReviewBody(
    {...customer,contractor:1},
    {photos:['example']}
  ),error=>error.status===403);
});

test('invalid photos fail before insertion',()=>{
  assert.throws(()=>validateReviewPhotos(['invalid']));
});

test('empty photo collection performs no database writes',async()=>{
  await insertReviewPhotos(
    async()=>{throw Error('Unexpected write');},
    'owner','review',[]
  );
});

test('photo insertion propagates database failure',async()=>{
  const photo={
    mimeType:'image/jpeg',
    bytes:Buffer.from([255,216,255,217])
  };

  await assert.rejects(
    insertReviewPhotos(
      async()=>{throw Error('Database failure');},
      'owner','review',[photo]
    ),
    /Database failure/
  );
});