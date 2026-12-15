import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createApi} from './server.mjs';
test('email management needs admin authentication; GET unsubscribe is read-only and POST opts out',async()=>{
  let routes=0,optouts=0;
  const emailCampaigns={enabled:true,route:async()=>{routes++;return {ok:true};},unsubscribe:async token=>{assert.equal(token,'a'.repeat(64));optouts++;}};
  const server=createApi({db:{execute:async()=>[[]]},adminKey:'test-admin',emailCampaigns});
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const base='http://127.0.0.1:'+server.address().port;
  try{
    assert.equal((await fetch(base+'/api/admin/email')).status,401);assert.equal(routes,0);
    assert.equal((await fetch(base+'/api/admin/email',{headers:{Authorization:'Bearer test-admin'}})).status,200);assert.equal(routes,1);
    const url=base+'/api/email/unsubscribe/'+'a'.repeat(64);
    const page=await fetch(url);assert.equal(page.status,200);assert.match(page.headers.get('content-type'),/text\/html/);assert.equal(optouts,0);assert.match(await page.text(),/<form method="POST">/);
    const result=await fetch(url,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'List-Unsubscribe=One-Click'});
    assert.equal(result.status,200);assert.equal(optouts,1);assert.match(await result.text(),/You are unsubscribed/);
  }finally{server.close();server.closeAllConnections();await once(server,'close');}
});
