import assert from 'node:assert/strict';
import {test} from 'node:test';
import {validateProject,createRequestStore,pricingMode} from './project-request.mjs';
import {marketplace} from './marketplace.mjs';
import {mapData} from './map-data.mjs';
import {createPayments} from './payments.mjs';
import {createApi} from './server.mjs';
const answers={contactName:'Sample Customer',contactPhone:'+1 202-555-0147',projectType:'Deck building',purpose:'Build a sample deck.',projectServices:['Construction service','Installation'],projectStatus:'Ready to hire',startTimeframe:'Within a month',estimatedBudgetCents:250025,additionalComments:'Sample private comments.'};
const property={id:1,name:'Sample home',address:'10 Example Street, Example City',pin:{latitude:31,longitude:74},photo:'private-photo',notes:'private access',size:'Large',type:'House',measurements:{driveway:'large'}};
const detail={...answers,pricingMode:'customer_budget',service:'snow',date:'2099-12-01T12:00:00.000Z',property,notes:'private notes',referencePhoto:'private-image',messages:[],total:null};
const worker={id:'worker',role:'contractor'};
const futureDay=new Date(Date.now()+86400000*2).toISOString().slice(0,10);
function fixture(){
  let saved;let commits=0;let rolls=0;
  const c={beginTransaction:async()=>{},commit:async()=>commits++,rollback:async()=>rolls++,release(){},execute:async(sql,args)=>{
    if(sql.startsWith('SELECT * FROM properties'))return [[{id:1,details:property}]];
    if(sql.startsWith('SELECT * FROM services'))return [[{id:'snow',title:'Snow Removal',service_category:'small'}]];
    if(sql.startsWith('SELECT * FROM bookings'))return [[{id:1,customer_id:'owner',contractor_id:null,status:'searching',version:0,details:detail}]];
    if(sql.startsWith('INSERT INTO bookings')){saved={sql,args,details:JSON.parse(args[1])};return [{insertId:1}];}
    if(sql.startsWith('UPDATE bookings')){saved={details:JSON.parse(args[0])};return [{affectedRows:1}];}
    assert.fail('Unexpected SQL: '+sql);
  }};
  return {store:createRequestStore({getConnection:async()=>c},true),get saved(){return saved;},get commits(){return commits;},get rolls(){return rolls;}};
}
test('budget validation accepts integer cents and rejects every invalid required answer',()=>{
  assert.equal(validateProject({...answers,startTimeframe:'As soon as possible'}).startTimeframe,'As soon as possible');
  assert.equal(validateProject(answers).estimatedBudgetCents,250025);
  for(const patch of [{contactName:'A'},{contactName:'a'.repeat(81)},{contactPhone:'123'},{contactPhone:'abc2025550147'},{contactPhone:'+1234567890123456'},{purpose:''},{purpose:'a'.repeat(501)},{projectStatus:'invalid'},{startTimeframe:'invalid'},{estimatedBudgetCents:0},{estimatedBudgetCents:1.2},{estimatedBudgetCents:100000001},{additionalComments:'a'.repeat(2001)}])assert.throws(()=>validateProject({...answers,...patch}),{status:400});
  assert.equal(pricingMode('customer_budget'),'customer_budget');assert.equal(pricingMode('calculated_quote'),'calculated_quote');assert.throws(()=>pricingMode('invalid'));
});
test('creation stores a budget snapshot without calling pricing or charging a total, with existing routing',async()=>{
  for(const bookingType of ['one_time','long_term']){
    const f=fixture();const result=await f.store.place({id:'owner',role:'customer'},{...answers,propertyId:1,service:'snow',scheduledDate:futureDay,utcOffsetMinutes:0,bookingType},{notes:'instructions',referencePhoto:null,messages:[]});
    assert.equal(result.total,null);assert.equal(f.saved.args[3],null);assert.equal(result.estimatedBudgetCents,250025);assert.equal(result.contactPhone,answers.contactPhone);assert.equal(result.dispatch_status,'pending_admin');assert.equal(f.commits,1);assert.equal(result.breakdown,undefined);
  }
});
test('budget editing changes answers and property instructions without requesting a quote',async()=>{
  const f=fixture();const result=await f.store.edit({id:'owner',role:'customer'},1,{...answers,estimatedBudgetCents:500000,notes:'edited',propertyNotes:'new access',scheduledDate:futureDay,utcOffsetMinutes:0,measurements:{driveway:'small'}});
  assert.equal(result.estimatedBudgetCents,500000);assert.equal(result.total,null);assert.equal(result.property.notes,'new access');assert.equal(result.property.measurements.driveway,'small');
  await assert.rejects(f.store.edit(worker,1,{}),{status:403});
});
test('contractor list/map/accept/release preserve offer location access while protecting contacts and photos',async()=>{
  const row={id:1,status:'searching',version:0,customer_id:'owner',contractor_id:null,dispatch_status:'assigned',assigned_contractor_id:worker.id,details:detail,customer_name:answers.contactName};
  const list=async r=>(await marketplace({method:'GET',path:'/api/bookings',user:worker,run:async()=>[r]}))[0];
  function noPrivate(value){const json=JSON.stringify(value);for(const privateValue of [answers.contactName,answers.contactPhone,answers.additionalComments,'private-photo','private-image','private notes'])assert.equal(json.includes(privateValue),false,privateValue);}
  const offer=await list(row);noPrivate(offer);assert.equal(offer.estimatedBudgetCents,250025);assert.equal(offer.purpose,answers.purpose);assert.deepEqual(offer.property.pin,property.pin);
  const map=await mapData(async()=>[],worker,[offer]);noPrivate(map);assert.equal(map.markers.length,1);
  const accepted=await marketplace({method:'POST',path:'/api/bookings/1',user:worker,read:async()=>({action:'accept'}),first:async sql=>sql.startsWith('SELECT b.*')?row:sql.includes('contractor_reviews')?{status:'Approved'}:undefined,run:async()=>({affectedRows:1})});
  assert.equal(accepted.contactPhone,answers.contactPhone);assert.deepEqual(accepted.property.pin,property.pin);
  for(const [action,status] of [['release','accepted'],['cancel','enRoute']]){
    const released=await marketplace({method:'POST',path:'/api/bookings/1',user:worker,read:async()=>({action}),first:async()=>({...row,status,contractor_id:worker.id}),run:async()=>({affectedRows:1})});noPrivate(released);
  }
  const ownerView=await list({...row,status:'accepted',contractor_id:worker.id});assert.equal(ownerView.contactName,answers.contactName);
});
test('estimated budgets cannot be sent to Stripe as service charges',async()=>{
  const payments=createPayments({},'test','https://example.test');
  await assert.rejects(payments.customerAction({id:'owner',role:'customer'},1,{action:'pay'},async()=>assert.fail('No payment writes allowed'),async()=>({details:detail})),{status:409});
});
test('admin order list, long-term queue and map receive all request answers; capabilities restore calculated mode',async()=>{
  const row={id:1,status:'searching',service:'snow',total:null,dispatch_status:'pending_admin',details:{...detail,bookingType:'long_term'},customer_name:'Account name'};
  const db={execute:async sql=>[sql.includes('FROM bookings')?[row]:[]]};
  const request=async(path,mode='customer_budget')=>{
    const api=createApi({db,adminKey:'test-admin',servicesPricing:true,pricing_mode:mode});
    return new Promise(resolve=>api.emit('request',{method:'GET',url:path,headers:{authorization:'Bearer test-admin'},socket:{remoteAddress:'127.0.0.1'}},{setHeader(){},writeHead(status){this.status=status;return this;},end(value){resolve({status:this.status,body:JSON.parse(value)});}}));
  };
  const {status,body}=await request('/api/admin/dashboard');assert.equal(status,200);
  assert.deepEqual(body.Orders,[]);assert.equal(body.LongTermJobs[0].contactPhone,answers.contactPhone);assert.equal(body.LongTermJobs[0].purpose,answers.purpose);assert.equal(body.LongTermJobs[0].estimatedBudgetCents,250025);
  const map=await request('/api/admin/map');assert.equal(map.body.markers[0].details.contactName,answers.contactName);
  assert.equal((await request('/api/auth/options')).body.pricing_mode,'customer_budget');
  assert.equal((await request('/api/auth/options','calculated_quote')).body.pricing_mode,'calculated_quote');
});
