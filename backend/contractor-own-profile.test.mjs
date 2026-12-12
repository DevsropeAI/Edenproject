import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createApi} from './server.mjs';

for(const scenario of ['contractor','customer','anonymous','unpublished']) {
  test('own public profile: '+scenario, async t=>{
    const queries=[];
    const db={execute:async(sql,args)=>{
      queries.push({sql,args});
      if(sql.includes('FROM sessions JOIN users')) return [[scenario==='anonymous'?undefined:{id:'signed-in-contractor',role:scenario==='customer'?'customer':'contractor'}].filter(Boolean)];
      if(sql.includes('SELECT slug,published FROM contractor_public_profiles'))return [[{slug:'my-business',published:0}]];
      throw Error('Unexpected query: '+sql);
    }};
    const server=createApi({db,contractorShowcase:true,pricing_mode:'calculated_quote'});
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    t.after(()=>new Promise(resolve=>server.close(resolve)));
    const response=await fetch(`http://127.0.0.1:${server.address().port}/api/contractor-public-profile`,{headers:{Authorization:'Bearer sample'}});
    assert.equal(response.status,scenario==='anonymous'?401:scenario==='customer'?403:200);
    if(response.status===200){
      assert.deepEqual(await response.json(),{profile:null});
      const lookup=queries.find(q=>q.sql.includes('SELECT slug,published'));
      assert.deepEqual(lookup.args,['signed-in-contractor']);
    }else{
      assert.equal(queries.some(q=>q.sql.includes('SELECT slug,published')),false);
    }
  });
}
