import {test} from 'node:test';
import assert from 'node:assert/strict';

import {
  validateCredential,
  createPortfolioCredentials
} from './contractor-portfolio-credentials.mjs';

import {
  contractorPortfolioRoute
} from './contractor-portfolio-routes.mjs';

const owner='a'.repeat(64);
const id='11111111-1111-4111-8111-111111111111';

test('validates public credentials',()=>{
  const value=validateCredential({
    kind:'award',
    title:'Professional achievement',
    issuedDate:'2026-01-01',
    publicLink:'https://example.com'
  });

  assert.equal(value.kind,'award');
  assert.equal(value.issuedDate,'2026-01-01');
});

test('rejects unsafe credential URLs',()=>{
  for(const publicLink of [
    'javascript:alert(1)',
    'file:///private',
    'https://username:password@example.com'
  ]){
    assert.throws(()=>validateCredential({
      kind:'credential',title:'Test',publicLink
    }));
  }
});

test('rejects invalid credential dates and types',()=>{
  assert.throws(()=>validateCredential({
    kind:'award',
    title:'Test',
    issuedDate:'2026-02-30'
  }));

  assert.throws(()=>validateCredential({
    kind:'private-document',
    title:'Test'
  }));
});

test('credential mutations require owner match',async()=>{
  const credentials=createPortfolioCredentials({
    transaction:async(owner,work)=>work({
      contractorId:owner,
      first:async(sql,...args)=>{
        assert.deepEqual(args,[owner,id]);
        return null;
      },
      run:async()=>assert.fail('Unauthorized write')
    }),
    ensure:async()=>{}
  });

  await assert.rejects(
    credentials.deleteCredential(owner,id),
    error=>error.status===404
  );
});

test('contractor credential management is blocked',async()=>{
  for(const [method,suffix] of [
    ['GET',''],
    ['POST',''],
    ['POST','/'+id],
    ['DELETE','/'+id]
  ]){
    await assert.rejects(
      contractorPortfolioRoute({
        portfolio:{},
        path:'/api/contractor-portfolio/credentials'+suffix,
        method,
        user:{id:owner,role:'contractor',contractor:1},
        read:async()=>assert.fail('Unauthorized body read')
      }),
      error=>error.status===403
    );
  }
});

test('admin credentials use selected contractor',async()=>{
  const body={kind:'badge',title:'Achievement'};

  const result=await contractorPortfolioRoute({
    portfolio:{
      async saveCredential(contractorId,value,recordId){
        assert.equal(contractorId,owner);
        assert.deepEqual(value,body);
        assert.equal(recordId,null);
        return {id};
      }
    },
    admin:true,
    method:'POST',
    path:'/api/admin/contractor-portfolio/'+owner+'/credentials',
    read:async()=>body
  });

  assert.deepEqual(result,{id});
});