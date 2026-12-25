import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const migration=readFileSync(
  new URL('./migrations/contractor-review-interactions.mjs',import.meta.url),
  'utf8'
);

const storage=readFileSync(
  new URL('./contractor-review-photos.mjs',import.meta.url),
  'utf8'
);

const startup=readFileSync(
  new URL('./migrations/startup.mjs',import.meta.url),
  'utf8'
);

test('photo storage uses original migration columns',()=>{
  for(const field of ['image_data','sort_order','mime_type']){
    assert.ok(migration.includes(field));
    assert.ok(storage.includes(field));
  }

  assert.doesNotMatch(storage,/image_bytes/);
  assert.doesNotMatch(storage,/p\.position/);
});

test('duplicate photo migration is not registered',()=>{
  assert.ok(startup.includes('contractorReviewInteractionsVersion'));
  assert.ok(!startup.includes('contractorReviewPhotosVersion'));
});

test('public photo retrieval requires approval and publication',()=>{
  assert.equal(
    (storage.match(/r\.published=1/g)||[]).length,2
  );

  assert.equal(
    (storage.match(/s\.moderation_status='approved'/g)||[]).length,2
  );
});