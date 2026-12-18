import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  contractorSlug,
  validContractorSlug
} from './contractor-public-slug.mjs';

test('generates a business-name slug',()=>{
  assert.equal(contractorSlug('James Contractor'),
    'james-contractor');
  assert.equal(contractorSlug('Unilock'),'unilock');
});

test('normalizes punctuation and accented characters',()=>{
  assert.equal(
    contractorSlug('Québec Stone & Pavers!'),
    'quebec-stone-and-pavers'
  );
});

test('provides suffixes for duplicate names',()=>{
  assert.equal(contractorSlug('James Contractor',2),
    'james-contractor-2');
});

test('protects reserved application routes',()=>{
  for(const name of ['login','admin','api','bookings','profile','contractor','contractor-business']){
    assert.notEqual(contractorSlug(name),name);
    assert.equal(validContractorSlug(name),false);
    assert.equal(validContractorSlug(contractorSlug(name)),true);
  }
});

test('keeps long slugs within the database limit',()=>{
  const slug=contractorSlug('a'.repeat(500),25);
  assert.ok(slug.length<=160);
  assert.ok(slug.endsWith('-25'));
  assert.equal(validContractorSlug(slug),true);
});

test('handles names without ASCII characters',()=>{
  assert.equal(validContractorSlug(contractorSlug('شركة')),true);
});

test('rejects unsafe slug values',()=>{
  for(const value of [
    '../admin','a/b','hello world','<script>','','a--b'
  ]){
    assert.equal(validContractorSlug(value),false);
  }
});
