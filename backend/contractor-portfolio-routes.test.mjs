import {test} from 'node:test';
import assert from 'node:assert/strict';

import {
  contractorPortfolioRoute
} from './contractor-portfolio-routes.mjs';

import {createApi} from './server.mjs';

const owner='a'.repeat(64);
const other='b'.repeat(64);
const id='11111111-1111-4111-8111-111111111111';

function fixture(){
  const calls=[];

  const portfolio=Object.fromEntries(
    [
      'list',
      'saveCategory',
      'saveProject',
      'deleteCategory',
      'deleteProject'
    ].map(method=>[
      method,
      async(...args)=>{
        calls.push([method,...args]);
        return {ok:true};
      }
    ])
  );

  const user={
    id:owner,
    role:'contractor',
    contractor:1
  };

  const route=options=>contractorPortfolioRoute({
    portfolio,
    user,
    path:'/api/contractor-portfolio',
    method:'GET',
    read:async()=>({name:'Patio'}),
    ...options
  });

  return {route,calls};
}

test('contractors cannot manage portfolio content',async()=>{
  const {route,calls}=fixture();

  const requests=[
    ['GET',''],
    ['POST','/categories'],
    ['POST','/categories/'+id],
    ['DELETE','/categories/'+id],
    ['POST','/projects'],
    ['POST','/projects/'+id],
    ['DELETE','/projects/'+id]
  ];

  for(const [method,suffix] of requests){
    await assert.rejects(
      route({
        method,
        path:'/api/contractor-portfolio'+suffix
      }),
      error=>error.status===403
    );
  }

  assert.equal(calls.length,0);
});

test('customers cannot manage portfolio content',async()=>{
  const {route,calls}=fixture();

  await assert.rejects(
    route({
      user:{
        id:owner,
        role:'customer',
        contractor:0
      },
      method:'POST',
      path:'/api/contractor-portfolio/projects'
    }),
    error=>error.status===403
  );

  assert.equal(calls.length,0);
});

test('anonymous users cannot manage portfolios',async()=>{
  const {route,calls}=fixture();

  await assert.rejects(
    route({user:null}),
    error=>error.status===403
  );

  assert.equal(calls.length,0);
});

test('contractors cannot bypass restrictions through admin URLs',async()=>{
  const {route,calls}=fixture();

  await assert.rejects(
    route({
      path:'/api/admin/contractor-portfolio/'+other,
      method:'POST'
    }),
    error=>error.status===403
  );

  assert.equal(calls.length,0);
});

test('admin route supports a selected contractor',async()=>{
  const {route,calls}=fixture();

  await route({
    admin:true,
    path:'/api/admin/contractor-portfolio/'+other
  });

  assert.deepEqual(calls,[
    ['list',other]
  ]);
});

test('admin can update a selected contractor project',async()=>{
  const {route,calls}=fixture();

  await route({
    admin:true,
    method:'POST',
    path:'/api/admin/contractor-portfolio/'+other+'/projects/'+id
  });

  assert.deepEqual(calls,[
    ['saveProject',other,{name:'Patio'},id]
  ]);
});

test('admin delete operations remain scoped to selected contractor',async()=>{
  const {route,calls}=fixture();

  await route({
    admin:true,
    method:'DELETE',
    path:'/api/admin/contractor-portfolio/'+other+'/projects/'+id
  });

  assert.deepEqual(calls,[
    ['deleteProject',other,id]
  ]);
});

test('admin can create portfolio categories',async()=>{
  const {route,calls}=fixture();

  await route({
    admin:true,
    method:'POST',
    path:'/api/admin/contractor-portfolio/'+other+'/categories'
  });

  assert.deepEqual(calls,[
    ['saveCategory',other,{name:'Patio'},null]
  ]);
});

test('admin can create portfolio projects',async()=>{
  const {route,calls}=fixture();

  const body={
    name:'Garden project',
    categoryId:id
  };

  await route({
    admin:true,
    method:'POST',
    path:'/api/admin/contractor-portfolio/'+other+'/projects',
    read:async()=>body
  });

  assert.deepEqual(calls,[
    ['saveProject',other,body,null]
  ]);
});

test('unsupported admin HTTP methods are rejected',async()=>{
  const {route}=fixture();

  await assert.rejects(
    route({
      admin:true,
      method:'PATCH',
      path:'/api/admin/contractor-portfolio/'+other
    }),
    error=>error.status===405
  );
});

test('real HTTP admin and session authentication gates protect portfolio routes',async()=>{
  const db={
    async execute(sql){
      if(sql.includes('FROM sessions JOIN users')){
        return [[]];
      }

      assert.fail('Unexpected database query: '+sql);
    },
    async getConnection(){
      assert.fail('Unauthenticated request reached portfolio');
    }
  };

  const server=createApi({
    db,
    adminKey:'test-admin-key',
    contractorPublicProfiles:true
  });

  await new Promise(resolve=>
    server.listen(0,'127.0.0.1',resolve)
  );

  try{
    const base='http://127.0.0.1:'+server.address().port;

    for(const path of [
      '/api/contractor-portfolio',
      '/api/admin/contractor-portfolio/'+owner
    ]){
      const result=await fetch(base+path);
      assert.equal(result.status,401);
    }
  }finally{
    await new Promise(resolve=>server.close(resolve));
  }
});
test('authenticated contractor HTTP requests cannot mutate portfolios',async()=>{
  const db={
    async execute(sql){
      if(sql.includes('FROM sessions JOIN users')){
        return [[{
          id:owner,
          role:'contractor',
          contractor:1,
          blocked:0
        }]];
      }

      assert.fail('Unexpected database query: '+sql);
    },

    async getConnection(){
      assert.fail('Contractor reached portfolio database');
    }
  };

  const server=createApi({
    db,
    adminKey:'test-admin-key',
    contractorPublicProfiles:true
  });

  await new Promise(resolve=>
    server.listen(0,'127.0.0.1',resolve)
  );

  try{
    const base='http://127.0.0.1:'+server.address().port;

    for(const [method,suffix] of [
      ['GET',''],
      ['POST','/categories'],
      ['POST','/categories/'+id],
      ['DELETE','/categories/'+id],
      ['POST','/projects'],
      ['POST','/projects/'+id],
      ['DELETE','/projects/'+id]
    ]){
      const result=await fetch(
        base+'/api/contractor-portfolio'+suffix,
        {
          method,
          headers:{
            Authorization:'Bearer contractor-test-session',
            'Content-Type':'application/json'
          },
          ...(method==='POST'
            ?{body:JSON.stringify({name:'Test'})}
            :{})
        }
      );

      assert.equal(result.status,403);
      await result.text();
    }

    const bypass=await fetch(
      base+'/api/admin/contractor-portfolio/'+owner,
      {
        headers:{
          Authorization:'Bearer contractor-test-session'
        }
      }
    );

    assert.equal(bypass.status,401);
    await bypass.text();

  }finally{
    await new Promise(resolve=>server.close(resolve));
  }
});
