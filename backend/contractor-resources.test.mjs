import test from 'node:test';
import assert from 'node:assert/strict';
import {validateContractorResource,createContractorResources} from './contractor-resources.mjs';

const sample={
  kind:'library',
  title:'Contractor guide',
  category:'Business',
  description:'Example guide',
  imageUrl:'/api/service-images/'+'a'.repeat(64)+'.webp',
  linkUrl:'https://example.com/guide',
  active:true,
  sortOrder:0
};

test('valid resource',()=>{
  assert.deepEqual(validateContractorResource(sample),sample);
});

test('reject unsafe links and invalid images',()=>{
  for(const linkUrl of ['javascript:alert(1)','http://example.com','https://user:pass@example.com']){
    assert.throws(()=>validateContractorResource({...sample,linkUrl}),{status:400});
  }
  assert.throws(()=>validateContractorResource({...sample,imageUrl:'/invalid'}),{status:400});
});

test('reject invalid publication settings',()=>{
  assert.throws(()=>validateContractorResource({...sample,active:'yes'}),{status:400});
  assert.throws(()=>validateContractorResource({...sample,kind:'other'}),{status:400});
});

test('customer cannot access contractor resources',async()=>{
  const store=createContractorResources(async()=>[]);
  await assert.rejects(store.route({
    path:'/api/contractor-resources',method:'GET',user:{role:'customer'}
  }),{status:403});
});

test('contractors only receive published resources',async()=>{
  const store=createContractorResources(async sql=>{
    if(sql.includes('information_schema'))return [{}];
    assert.match(sql,/WHERE active=1/);
    return [{id:1,...sample}];
  });
  const result=await store.route({
    path:'/api/contractor-resources',method:'GET',user:{role:'contractor'}
  });
  assert.equal(result.items.length,1);
});

test('contractors cannot modify resources',async()=>{
  const store=createContractorResources(async()=>[{}]);
  await assert.rejects(store.route({
    path:'/api/contractor-resources',method:'POST',user:{role:'contractor'}
  }),{status:405});
});

test('admin can create resources',async()=>{
  const store=createContractorResources(async(sql,...args)=>{
    if(sql.includes('information_schema'))return [{}];
    assert.match(sql,/INSERT INTO contractor_resources/);
    assert.equal(args[0],'library');
    return {insertId:7};
  });
  const result=await store.route({
    path:'/api/admin/contractor-resources',method:'POST',
    admin:true,read:async()=>sample
  });
  assert.equal(result.id,7);
});