import assert from 'node:assert/strict';
import {once} from 'node:events';
import test from 'node:test';
import {createApi} from './server.mjs';

test('sales mode defaults off and collects attributed guest leads once after activation',async t=>{
  let config;
  const records=new Map();
  const sent=[];
  const db={execute:async(sql,args)=>{
    if(sql.startsWith('CREATE TABLE'))return [{}];
    if(sql.startsWith('SELECT config'))return [config?[{config}]:[]];
    if(sql.startsWith('INSERT INTO sales_funnel_config')){
      const next=JSON.parse(args[0]);
      config=sql.includes('JSON_EXTRACT')&&config ? {...next,enabled:config.enabled}
        : config ? {...config,enabled:next.enabled} : next;
      return [{}];
    }
    if(sql.startsWith('INSERT INTO sales_funnel_leads')){
      const [id,details,photo,photo_type,notification]=args;
      if(records.has(id))return [{affectedRows:0}];
      records.set(id,{id,details,photo,photo_type,notification,status:'New',history:null});
      return [{affectedRows:1}];
    }
    if(sql.includes("SET notification='sending'")){
      const row=records.get(args[0]);
      const available=['pending','failed'].includes(row?.notification);
      if(available)row.notification='sending';
      return [{affectedRows:Number(available)}];
    }
    if(sql.startsWith('SELECT details'))return [[records.get(args[0])]];
    if(sql.includes("SET notification='sent'")){
      records.get(args[0]).notification='sent';
      return [{affectedRows:1}];
    }
    if(sql.startsWith('SELECT id,created_at'))return [[...records.values()]];
    assert.fail(sql);
  }};
  const api=createApi({db,adminKey:'test-admin',sendSalesFunnelLead:async(id,lead)=>sent.push([id,lead])});
  api.listen(0,'127.0.0.1');
  await once(api,'listening');
  t.after(()=>api.close());
  const base='http://127.0.0.1:'+api.address().port+'/api';
  const admin='/admin/sales-funnel';
  const guest='/sales-funnel/leads';
  const request=(route,body,authenticated=false)=>fetch(base+route,{
    method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(authenticated?{Authorization:'Bearer test-admin'}:{})},
    ...(body?{body:JSON.stringify(body)}:{})
  });
  const lead={id:'da17ffe9-ab2c-4f53-abde-9e6c203ffaae',name:'Example Person',email:'example@example.test',
    phone:'416-555-0100',location:'M5V 2T6',service:'commercial-snow-removal',customer:'business',property:'commercial',
    requirements:'Seasonal plowing',campaign:{ref:'PM001',utm_campaign:'winter'}};
  assert.equal((await (await request('/sales-funnel')).json()).enabled,false);
  assert.equal((await request(guest,lead)).status,404);
  assert.equal((await request(admin,{action:'switch',enabled:true})).status,401);
  assert.equal((await (await request(admin,{action:'switch',enabled:true},true)).json()).enabled,true);
  const edited=await (await request(admin,{...config,season:'spring',enabled:false},true)).json();
  assert.equal(edited.season,'spring');
  assert.equal(edited.enabled,true);
  assert.equal((await request(guest,{...lead,email:'invalid'})).status,400);
  for(let n=0;n<2;n++){
    const response=await request(guest,lead);
    assert.equal(response.status,200);
    assert.deepEqual(await response.json(),{reference:lead.id});
  }
  const list=await (await request(admin,null,true)).json();
  assert.equal(list.leads.length,1);
  assert.equal(list.leads[0].details.campaign.ref,'PM001');
  assert.equal(list.leads[0].details.season,'spring');
  assert.equal(sent.length,1);
  const callback = {id:'da17ffe9-ab2c-4f53-abde-9e6c203ffaaf',form:'snow-callback',
    service:'snow-removal',phone:lead.phone,email:lead.email,urgency:'urgent'};
  assert.equal((await request(guest,{...callback,service:'kitchen-renovation'})).status,400);
  assert.equal((await request(guest,{...callback,phone:''})).status,400);
  assert.equal((await request(guest,{...callback,email:''})).status,400);
  assert.equal((await request(guest,callback)).status,200);
  const savedCallback=(await (await request(admin,null,true)).json()).leads.find(row=>row.id===callback.id);
  assert.equal(savedCallback.status,'New');
  assert.equal(savedCallback.details.urgency,'urgent');
  assert.equal(savedCallback.details.phone,lead.phone);
  assert.equal(savedCallback.details.email,lead.email);
  assert.equal((await (await request(admin,{action:'switch',enabled:false},true)).json()).enabled,false);
  assert.equal((await request(guest,lead)).status,404);
});
