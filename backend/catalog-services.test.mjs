import assert from 'node:assert/strict';
import {test} from 'node:test';
import {catalogAdmin,importCatalogServices} from './catalog-routes.mjs';

test('TXT import persists chosen icons and skips existing or repeated service names',async()=>{
  const inserted=[];
  const connection={
    query:async()=>[[{acquired:1}]],release(){},beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>{},
    execute:async(sql,args)=>{
      if(sql.startsWith('SELECT'))return [[{title:'House Cleaning'}]];
      inserted.push(args);
      return [{affectedRows:1}];
    },
  };
  const result=await importCatalogServices({getConnection:async()=>connection},[
    {title:'house cleaning',iconKey:'cleaning'},
    {title:'Electrical',iconKey:'electrical'},
    {title:'ELECTRICAL',iconKey:'shop'},
  ]);
  assert.deepEqual(result,{added:1,skipped:2});
  assert.deepEqual(inserted[0].slice(1),['Electrical','electrical']);
});
import {createApi} from './server.mjs';

const valid={title:'Window Cleaning',priceCents:7500,status:'Active',shortDescription:'Windows and frames',estimatedDurationMinutes:60,minimumPriceCents:0,imageUrl:''};
test('admin creates an arbitrary service with cents and a stable ID; category is not selected',async()=>{
  const calls=[];
  const result=await catalogAdmin({path:'/api/admin/services',method:'POST',read:async()=>valid,run:async(...args)=>{calls.push(args);return {affectedRows:1};}});
  assert.match(result.id,/^svc[a-f0-9]{16}$/);
  assert.match(calls[0][0],/^INSERT INTO services/);
  assert.doesNotMatch(calls[0][0],/service_category/);
  assert.deepEqual(calls[0].slice(1),[result.id,'Window Cleaning',7500,1,'Windows and frames',null,60,0,'CAD']);
});
test('invalid service input is rejected before any write',async()=>{
  for(const change of [{title:''},{title:'x'.repeat(101)},{priceCents:1.5},{priceCents:99},{status:'Other'},{imageUrl:'javascript:alert(1)'},{estimatedDurationMinutes:0},{minimumPriceCents:-1}]){
    await assert.rejects(catalogAdmin({path:'/api/admin/services',method:'POST',read:async()=>({...valid,...change}),run:async()=>assert.fail('Unexpected write')}),{status:400});
  }
});
test('renaming preserves contractor primary service and edits atomically without changing old orders',async()=>{
  const events=[];
  const connection={beginTransaction:async()=>events.push('begin'),commit:async()=>events.push('commit'),rollback:async()=>events.push('rollback'),release:()=>events.push('release'),execute:async(sql,args)=>{
    events.push([sql,args]);
    if(sql.startsWith('SELECT'))return [[{title:'Old service'}]];
    assert.doesNotMatch(sql,/bookings/);
    return [{affectedRows:1}];
  }};
  await catalogAdmin({path:'/api/admin/services/custom',method:'POST',read:async()=>({...valid,status:'Inactive'}),db:{getConnection:async()=>connection}});
  assert.equal(events[0],'begin');
  assert.match(events[2][0],/^UPDATE users SET service=/);
  assert.equal(events[3][1][0],0);
  assert.deepEqual(events.slice(-2),['commit','release']);
});
test('service creation endpoint rejects non-admin credentials',async()=>{
  const api=createApi({db:{execute:async()=>assert.fail('Unexpected database call')},adminKey:'admin-test',servicesPricing:true});
  const response=await new Promise(resolve=>api.emit('request',{method:'POST',url:'/api/admin/services',headers:{authorization:'Bearer contractor-session'},socket:{remoteAddress:'127.0.0.1'}},{setHeader(){},writeHead(status){this.status=status;return this;},end(){resolve(this.status);}}));
  assert.equal(response,401);
});

test('service image and status edits preserve the existing price when omitted',async()=>{
  const calls=[];
  await catalogAdmin({path:'/api/admin/services/snow',method:'POST',read:async()=>({status:'Active',imageUrl:'/api/service-images/'+ 'a'.repeat(64)+'.jpg'}),run:async(sql,...args)=>{calls.push([sql,...args]);return {affectedRows:1};}});
  assert.match(calls[0][0],/price_cents=COALESCE\(\?,price_cents\)/);
  assert.equal(calls[0][2],null);
  assert.equal(calls[0][7],'/api/service-images/'+'a'.repeat(64)+'.jpg');
  assert.equal(calls[0][8],'snow');
});
test('service creation without a visible price uses the legacy-compatible internal default',async()=>{
  let saved;
  await catalogAdmin({path:'/api/admin/services',method:'POST',read:async()=>({title:'Invented Test Service',status:'Active'}),run:async(...args)=>{saved=args;return {affectedRows:1};}});
  assert.equal(saved[3],100);
});
test('service image paths cannot refer to arbitrary local files',async()=>{
  for(const imageUrl of ['/etc/passwd','/api/service-images/../secret','data:image/svg+xml,test'])
    await assert.rejects(catalogAdmin({path:'/api/admin/services/snow',method:'POST',read:async()=>({...valid,imageUrl}),run:async()=>assert.fail('Unexpected write')}),{status:400});
});

test('concurrent creates, duplicate renames and archived services obey catalog name rules',async()=>{
  const rows=[{id:'cleaning',title:'House Cleaning'}];
  let tail=Promise.resolve();
  const db={getConnection:async()=>{
    let unlock;
    return {release(){},query:async sql=>{
      if(sql.includes('GET_LOCK')){
        const previous=tail;
        tail=new Promise(resolve=>{unlock=resolve;});
        await previous;return [[{acquired:1}]];
      }
      unlock();return [[]];
    },execute:async(sql,args)=>{
      if(sql.startsWith('SELECT id,title'))return [rows.filter(row=>!row.archived)];
      if(sql.startsWith('INSERT INTO services')){
        rows.push({id:args[0],title:args[1]});return [{affectedRows:1}];
      }
      if(sql.startsWith('UPDATE services SET active=0')){
        const row=rows.find(row=>row.id===args[0]);row.archived=true;return [{affectedRows:1}];
      }
      assert.fail(sql);
    }};
  }};
  const call=(title,id='',method='POST')=>catalogAdmin({path:'/api/admin/services'+(id?'/'+id:''),method,read:async()=>({...valid,title}),db,serviceLifecycle:true});
  const results=await Promise.allSettled([call('Window Cleaning'),call(' window   CLEANING ')]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(results.find(r=>r.status==='rejected').reason.status,409);
  const id=rows[1].id;
  await assert.rejects(call(' HOUSE cleaning ',id),{status:409});
  await call('',id,'DELETE');
  await assert.rejects(call('New Name',id),{status:404});
  await call('Window Cleaning');
  assert.equal(rows.filter(r=>!r.archived).length,2);
});
