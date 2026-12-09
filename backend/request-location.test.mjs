import {test} from 'node:test';
import assert from 'node:assert/strict';
import {customerRequestLocation,validateRequestLocation} from './request-location.mjs';
const location={address:'Invented project address',pin:{latitude:31.5,longitude:74.3}};
test('remembered locations are validated and saved without replacing preferences',async()=>{
  const calls=[];
  const result=await customerRequestLocation({method:'POST',user:{id:'owner',role:'customer'},read:async()=>location,run:async(...args)=>{calls.push(args);return {};}});
  assert.deepEqual(result.location,location);
  assert.match(calls[0][0],/JSON_MERGE_PATCH/);assert.equal(calls[0][1],'owner');
  assert.deepEqual(JSON.parse(calls[0][2]),{requestLocation:location});
  for(const value of [{}, {...location,pin:{latitude:NaN,longitude:74}}, {...location,pin:{latitude:31,longitude:181}}])assert.throws(()=>validateRequestLocation(value),{status:400});
});
test('each customer receives their own last location across services',async()=>{
  const calls=[];
  const result=await customerRequestLocation({method:'GET',user:{id:'owner',role:'customer'},run:async(sql,...args)=>{calls.push([sql,...args]);return [{details:{requestLocation:location,notifications:true}}];}});
  assert.deepEqual(result,{location});assert.equal(calls[0][1],'owner');assert.equal(calls.length,1);
});
test('customers without saved preferences can reuse their last booked address',async()=>{
  const result=await customerRequestLocation({method:'GET',user:{id:'owner',role:'customer'},run:async sql=>sql.includes('preferences')?[]:[{details:{property:location}}]});
  assert.deepEqual(result,{location});
});
test('contractors cannot read or overwrite remembered customer locations',async()=>{
  for(const method of ['GET','POST'])await assert.rejects(customerRequestLocation({method,user:{role:'contractor'},run:()=>assert.fail('No query allowed')}),{status:403});
});
