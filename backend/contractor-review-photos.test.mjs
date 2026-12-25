import test from 'node:test';
import assert from 'node:assert/strict';

import {
  validateReviewPhotos,
  insertReviewPhotos,
  listPublishedReviewPhotos,
  publishedReviewPhoto
} from './contractor-review-photos.mjs';

const jpeg=Buffer.from([
  255,216,255,224,0,0,255,217
]).toString('base64');

test('optional photos default to empty',()=>{
  assert.deepEqual(validateReviewPhotos(undefined),[]);
  assert.deepEqual(validateReviewPhotos([]),[]);
});

test('reject invalid photo collection',()=>{
  assert.throws(()=>validateReviewPhotos(null));
  assert.throws(()=>validateReviewPhotos('photo'));
  assert.throws(()=>validateReviewPhotos({}));
});

test('maximum five photos',()=>{
  assert.equal(
    validateReviewPhotos(Array(5).fill(jpeg)).length,5
  );
  assert.throws(
    ()=>validateReviewPhotos(Array(6).fill(jpeg))
  );
});

test('JPEG signature recognized',()=>{
  const [photo]=validateReviewPhotos([jpeg]);
  assert.equal(photo.mimeType,'image/jpeg');
  assert.ok(Buffer.isBuffer(photo.bytes));
});

test('reject SVG and arbitrary text',()=>{
  const svg=Buffer.from('<svg></svg>').toString('base64');
  assert.throws(()=>validateReviewPhotos([svg]));
  assert.throws(()=>validateReviewPhotos(['invalid']));
});

test('reject malformed base64',()=>{
  for(const value of ['', '!!!','abcd===','a','abc\n']){
    assert.throws(()=>validateReviewPhotos([value]));
  }
});

test('reject oversized photos',()=>{
  const photo=Buffer.alloc(500001).toString('base64');
  assert.throws(()=>validateReviewPhotos([photo]));
});

test('reject incomplete JPEG',()=>{
  const photo=Buffer.from([255,216,255,0]).toString('base64');
  assert.throws(()=>validateReviewPhotos([photo]));
});

test('store ordered photos using bound parameters',async()=>{
  const calls=[];
  const query=async(...args)=>{calls.push(args);};
  const photos=validateReviewPhotos([jpeg,jpeg]);

  await insertReviewPhotos(query,'owner','review',photos);

  assert.equal(calls.length,2);
  assert.match(calls[0][3],/^[a-f0-9-]{36}$/);
  assert.notEqual(calls[0][3],calls[1][3]);
  assert.equal(calls[0][4],0);
  assert.equal(calls[1][4],1);
  assert.equal(calls[0][5],'image/jpeg');
  assert.ok(Buffer.isBuffer(calls[0][6]));
});

test('public metadata requires approval and publication',async()=>{
  const query=async(sql,...args)=>{
    assert.match(sql,/r\.published=1/);
    assert.match(sql,/s\.moderation_status='approved'/);
    assert.deepEqual(args,['owner','review']);
    return [];
  };

  await listPublishedReviewPhotos(query,'owner','review');
});

test('private or missing photo returns 404',async()=>{
  await assert.rejects(
    publishedReviewPhoto(async()=>[],'owner','review',0),
    error=>error.status===404
  );
});

test('invalid position rejected before database query',async()=>{
  await assert.rejects(
    publishedReviewPhoto(
      async()=>{throw Error('Unexpected query');},
      'owner','review',5
    ),
    error=>error.status===400
  );
});

test('published image retrieval requires approval',async()=>{
  const query=async(sql)=>{
    assert.match(sql,/r\.published=1/);
    assert.match(sql,/s\.moderation_status='approved'/);
    return [{mimeType:'image/jpeg',bytes:Buffer.from(jpeg,'base64')}];
  };

  const result=await publishedReviewPhoto(
    query,'owner','review',0
  );

  assert.equal(result.mimeType,'image/jpeg');
});