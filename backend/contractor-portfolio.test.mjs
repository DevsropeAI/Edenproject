import {test} from 'node:test';
import assert from 'node:assert/strict';

import {
  validateCategory,
  validateProject,
  createContractorPortfolio
} from './contractor-portfolio.mjs';

const id='11111111-1111-4111-8111-111111111111';
const owner='a'.repeat(64);

test('accepts contractor-defined categories',()=>{
  assert.deepEqual(
    validateCategory({name:' Patio '}),
    {name:'Patio',sortOrder:0}
  );
});

test('rejects invalid category values',()=>{
  for(const value of [
    '',null,25,'a'.repeat(121)
  ]){
    assert.throws(()=>validateCategory({name:value}));
  }

  assert.throws(()=>validateCategory({
    name:'Pool',sortOrder:-1
  }));
});

test('creates unpublished projects by default',()=>{
  assert.deepEqual(
    validateProject({
      name:'Outdoor patio',
      categoryId:id
    }),
    {
      name:'Outdoor patio',
      categoryId:id,
      description:'',
      sortOrder:0,
      published:false
    }
  );
});

test('rejects invalid project identifiers',()=>{
  assert.throws(()=>validateProject({
    name:'Pool',
    categoryId:'invalid'
  }));
});

test('rejects oversized descriptions',()=>{
  assert.throws(()=>validateProject({
    name:'Pool',
    categoryId:id,
    description:'a'.repeat(5001)
  }));
});

test('requires boolean publication status',()=>{
  assert.throws(()=>validateProject({
    name:'Pool',
    categoryId:id,
    published:'true'
  }));
});

test('unavailable migration never accesses database',async()=>{
  const portfolio=createContractorPortfolio({
    db:{
      getConnection(){
        assert.fail('Unexpected database access');
      }
    },
    enabled:false
  });

  await assert.rejects(
    portfolio.list(owner),
    error=>error.status===503
  );
});

function fixture(handler){
  const calls=[];
  const db={
    async getConnection(){
      return {
        async beginTransaction(){
          calls.push('begin');
        },
        async execute(sql,args){
          calls.push({sql,args});

          if(sql.includes('FROM users WHERE id=')){
            return [[{id:owner,name:'Test contractor'}]];
          }

          if(sql.includes('FROM contractor_profiles WHERE')){
            return [[{
              details:{businessName:'Test Business'}
            }]];
          }

          return [await handler(sql,args)];
        },
        async commit(){
          calls.push('commit');
        },
        async rollback(){
          calls.push('rollback');
        },
        release(){
          calls.push('release');
        }
      };
    }
  };

  return {
    calls,
    portfolio:createContractorPortfolio({
      db,enabled:true
    })
  };
}

test('existing profiles without portfolios return empty lists',async()=>{
  const {portfolio}=fixture((sql,args)=>{
    assert.match(sql,/FROM contractor_public_profiles/);
    assert.deepEqual(args,[owner]);

    return [];
  });

  assert.deepEqual(
    await portfolio.list(owner),
    {
      publicProfile:null,
      categories:[],
      projects:[]
    }
  );
});

test('foreign categories cannot be assigned to projects',async()=>{
  const {portfolio,calls}=fixture((sql,args)=>{
    if(sql.startsWith('SELECT slug')){
      return [{slug:'test-business'}];
    }

    if(sql.includes('FROM contractor_portfolio_categories')){
      assert.deepEqual(args,[owner,id]);
      return [];
    }

    assert.fail('Unexpected SQL: '+sql);
  });

  await assert.rejects(
    portfolio.saveProject(owner,{
      name:'New project',categoryId:id
    }),
    error=>error.status===404
  );

  assert.ok(calls.includes('rollback'));
  assert.ok(!calls.includes('commit'));
});

test('cannot delete a category containing projects',async()=>{
  const {portfolio,calls}=fixture((sql,args)=>{
    if(sql.includes('FROM contractor_portfolio_categories')){
      return [{id}];
    }

    if(sql.includes('FROM contractor_projects')){
      return [{id}];
    }

    assert.fail('Unexpected SQL: '+sql);
  });

  await assert.rejects(
    portfolio.deleteCategory(owner,id),
    error=>error.status===409
  );

  assert.ok(calls.includes('rollback'));
  assert.ok(!calls.some(call=>
    call.sql?.startsWith('DELETE')
  ));
});

test('cannot delete a project containing media',async()=>{
  const {portfolio,calls}=fixture((sql,args)=>{
    if(sql.includes('FROM contractor_projects')){
      return [{id}];
    }

    if(sql.includes('FROM contractor_portfolio_media')){
      return [{id}];
    }

    assert.fail('Unexpected SQL: '+sql);
  });

  await assert.rejects(
    portfolio.deleteProject(owner,id),
    error=>error.status===409
  );

  assert.ok(calls.includes('rollback'));
});