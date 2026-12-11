import {test} from 'node:test';
import assert from 'node:assert/strict';

import {
  createPublicContractors,
  publicBusinessFields
} from './public-contractor-profile.mjs';

import {
  contractorPortfolioRoute
} from './contractor-portfolio-routes.mjs';

import {decodeImage} from './contractor-profile-media.mjs';

test('public profile excludes private business fields',()=>{
  const result=publicBusinessFields({
    show_phone:0,
    show_address:0,
    phone:'private phone',
    details:{
      businessName:'Example',
      address:'Private address',
      questionnaire:{annualRevenue:'Private'},
      website:'javascript:alert(1)',
      businessDescription:'Business description'
    }
  });

  assert.equal(result.phone,'');
  assert.equal(result.address,'');
  assert.equal(result.website,'');
  assert.equal(result.questionnaire,undefined);
  assert.equal(result.about,'Business description');
});

test('contact details require explicit visibility',()=>{
  const result=publicBusinessFields({
    show_phone:1,
    show_address:1,
    phone:'Business telephone',
    details:{address:'Business address'}
  });

  assert.equal(result.phone,'Business telephone');
  assert.equal(result.address,'Business address');
});

test('unpublished or blocked profiles are unavailable',async()=>{
  const profiles=createPublicContractors({
    enabled:true,
    first:async(sql,slug)=>{
      assert.match(sql,/p.published=1/);
      assert.match(sql,/u.blocked=0/);
      assert.equal(slug,'test-business');
      return null;
    },
    run:async()=>assert.fail('Private profile read')
  });

  await assert.rejects(
    profiles.profile('test-business'),
    error=>error.status===404
  );
});

test('unpublished media cannot be accessed',async()=>{
  const profiles=createPublicContractors({
    enabled:true,
    first:async(sql)=>{
      assert.match(sql,/p.published=1/);
      assert.match(sql,/j.published=1/);
      assert.match(sql,/u.blocked=0/);
      return null;
    }
  });

  await assert.rejects(
    profiles.media('test-business',
      '11111111-1111-4111-8111-111111111111'),
    error=>error.status===404
  );
});

test('contractors cannot upload or publish profiles',async()=>{
  for(const suffix of ['/visibility','/media']){
    await assert.rejects(
      contractorPortfolioRoute({
        portfolio:{},
        path:'/api/contractor-portfolio'+suffix,
        method:'POST',
        user:{role:'contractor',contractor:1},
        read:async()=>assert.fail('Unauthorized body read')
      }),
      error=>error.status===403
    );
  }
});

test('invalid images are rejected',()=>{
  for(const value of [
    null,
    'invalid',
    Buffer.from('<svg></svg>').toString('base64'),
    'a'.repeat(3000000)
  ]){
    assert.throws(()=>decodeImage(value));
  }
});

test('valid PNG is accepted',()=>{
  const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jP1sAAAAASUVORK5CYII=';

  assert.equal(decodeImage(png).mimeType,'image/png');
});