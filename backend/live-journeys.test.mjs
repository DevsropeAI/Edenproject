import {test} from 'node:test';
import assert from 'node:assert/strict';
import {liveJourneys} from './live-journeys.mjs';
import {createApi} from './server.mjs';
test('live admin alerts identify recipient and destination, exclude stale/invalid points and personal payloads',async()=>{
  const row={id:1,contractor_id:'example',contractor_name:'Example contractor',customer_name:'Example customer',latitude:31,longitude:74,shared_at:Date.now(),details:{contactName:'Example request contact',contactPhone:'+12025550123',property:{address:'Example destination'},messages:[{text:'Private chat'}]}};
  const result=await liveJourneys(async(sql,cutoff)=>{assert.match(sql,/b.status='enRoute'/);assert.ok(cutoff<=Date.now()-30000);return [row,{...row,id:2,shared_at:Date.now()-60000},{...row,id:3,latitude:null}];});
  assert.equal(result.journeys.length,1);assert.equal(result.journeys[0].customerName,'Example request contact');assert.equal(result.journeys[0].destination,'Example destination');assert.doesNotMatch(JSON.stringify(result),/12025550123|Private chat|messages|contactPhone/);
});
test('admin live journey endpoint rejects non-admin credentials',async()=>{
  const api=createApi({adminKey:'example-key',db:{execute:async()=>[[]]}});
  const get=token=>new Promise(resolve=>api.emit('request',{method:'GET',url:'/api/admin/live-journeys',headers:{authorization:'Bearer '+token},socket:{remoteAddress:'127.0.0.1'}},{setHeader(){},writeHead(status){this.status=status;return this;},end(value){resolve({status:this.status,body:JSON.parse(value)});}}));
  assert.equal((await get('contractor-token')).status,401);assert.deepEqual(await get('example-key'),{status:200,body:{journeys:[]}});
});
