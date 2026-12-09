import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createAdminNotifications} from './admin-notifications.mjs';
import {createApi} from './server.mjs';
import {mergeNotificationPage} from '../admin/app/notification-items.mjs';
import {adminNotificationLink} from '../admin/app/admin-notification-link.mjs';
import {runAdminNotificationsMigration} from './migrations/runner.mjs';

test('notification migration applies or resumes under the lock and skips the second run',async()=>{
  for(const existing of [false,true]){
    let table=existing,applied=false,creates=0;
    const c={release(){},query:async(sql)=>{
      if(sql.includes('GET_LOCK'))return [[{acquired:1}]];
      if(sql.startsWith('CREATE TABLE')){table=true;creates++;return [[]];}
      if(sql.startsWith('SHOW COLUMNS'))return [['id','dedupe_key','entity_type','target_id','section','title','message','created_at','read_at'].map(Field=>({Field}))];
      if(sql.startsWith('SHOW INDEX'))return [[{Key_name:'uq_admin_notification_event',Non_unique:0}]];
      return [[]];
    },execute:async(sql,args)=>{
      if(sql.includes('information_schema.TABLES'))return [[{n:args[0]==='schema_migrations'||table?1:0}]];
      if(sql.startsWith('SELECT version'))return [applied?[{version:'006_admin_notifications'}]:[]];
      if(sql.startsWith('INSERT IGNORE')){applied=true;return [{}];}
      assert.fail(sql);
    }};
    const db={getConnection:async()=>c};
    assert.equal((await runAdminNotificationsMigration(db)).status,'applied');
    assert.equal((await runAdminNotificationsMigration(db)).status,'skipped');
    assert.equal(creates,existing?0:1);
  }
});

function fixture(){
  const rows=[],bookings=[],support=[],documents=[],payments=[];
  const section=row=>{
    const booking=bookings.find(b=>String(b.id)===row.targetId);
    return row.entity==='booking'&&booking?(booking.contractor_id||booking.assigned_contractor_id?'Orders':'ServiceRequests'):row.section;
  };
  const db={execute:async(sql,args=[])=>{
    if(sql.startsWith('INSERT IGNORE INTO admin_notifications')){
      if(!rows.some(row=>row.key===args[0]))rows.push({id:rows.length+1,key:args[0],entity:args[1],targetId:args[2],section:args[3],title:args[4],message:args[5],createdAt:new Date().toISOString(),readAt:null});
      return [{affectedRows:1}];
    }
    if(sql.startsWith('SELECT id,status,details'))return [sql.includes('WHERE id=?')?bookings.filter(row=>row.id===args[0]):bookings];
    if(sql.startsWith('SELECT contractor_id'))return [bookings.filter(row=>row.id===args[0])];
    if(sql.includes('FROM account_images'))return [documents];
    if(sql.includes('FROM support'))return [support];
    if(sql.includes('FROM payment_orders'))return [payments];
    if(sql.startsWith('SELECT COALESCE(MAX'))return [[{id:rows.length}]];
    if(sql.startsWith('SELECT n.id'))return [rows.filter(row=>row.id<=args[0]&&(args.length===1||row.id<args[1])&&(!sql.includes("AND n.title LIKE 'Quotation %'")||row.title.startsWith('Quotation '))&&(!sql.includes("AND (n.title LIKE 'Contractor %request #%'")||/^Contractor .*request #/.test(row.title))).toReversed().slice(0,11).map(row=>({...row,section:section(row)}))];
    if(sql.includes('COUNT(DISTINCT')){
      const counts=new Map();for(const row of rows.filter(row=>!row.readAt)){const key=section(row);if(!counts.has(key))counts.set(key,new Set());counts.get(key).add(row.entity+':'+row.targetId);}
      return [[...counts].map(([section,items])=>({section,count:items.size}))];
    }
    if(sql.startsWith('SELECT COUNT(*)'))return [[{n:rows.filter(row=>!row.readAt).length}]];
    if(sql.startsWith('UPDATE admin_notifications')){
      for(const row of rows){const matches=sql.includes('WHERE id IN')?args.includes(row.id):row.id<=args[0]&&section(row)===args[1]&&args.slice(2).includes(row.targetId);if(matches)row.readAt??=new Date().toISOString();}
      return [{affectedRows:1}];
    }
    assert.fail(sql);
  }};
  return {rows,bookings,support,documents,payments,notifications:createAdminNotifications(db)};
}
test('menu badges count distinct unread records and read state persists through synchronization',async()=>{
  const f=fixture();
  for(let id=1;id<=4;id++)f.bookings.push({id,status:'searching',details:{bookingType:id===4?'one_time':'long_term'}});
  let data=await f.notifications.list();assert.equal(data.counts.ServiceRequests,4);
  await f.notifications.read({section:'ServiceRequests',targets:['1','2'],throughId:data.snapshotId});
  data=await f.notifications.list();assert.equal(data.counts.ServiceRequests,2);assert.equal(data.unread,2);assert.equal(f.rows.length,4);
  f.bookings[2].assigned_contractor_id='worker';
  data=await f.notifications.list();assert.equal(data.counts.Orders,1);assert.equal(data.counts.ServiceRequests,1);
});
test('history returns ten notifications per page without repeats and validates input',async()=>{
  const f=fixture();for(let i=0;i<23;i++)f.support.push({id:'support'+i,status:'Open'});
  const first=await f.notifications.list();const second=await f.notifications.list(first.items.at(-1).id);const third=await f.notifications.list(second.items.at(-1).id);
  assert.deepEqual([first.items.length,second.items.length,third.items.length],[10,10,3]);
  assert.equal(third.hasMore,false);assert.equal(new Set([...first.items,...second.items,...third.items].map(item=>item.id)).size,23);
  await assert.rejects(f.notifications.list('bad'),{status:400});
  await assert.rejects(f.notifications.read({ids:[]}),{status:400});
  await assert.rejects(f.notifications.read({section:'Invalid',targets:['1'],throughId:1}),{status:400});
  await f.notifications.read({ids:[first.items[0].id]});assert.ok((await f.notifications.list()).items[0].readAt);
});
test('history can load ten more repeatedly through more than three pages',async()=>{
  const f=fixture();for(let i=0;i<43;i++)f.support.push({id:'support'+i,status:'Open'});
  let page=await f.notifications.list();const sizes=[],ids=[];
  do {
    sizes.push(page.items.length);ids.push(...page.items.map(item=>item.id));
    if(!page.hasMore)break;
    page=await f.notifications.list(page.items.at(-1).id);
  }while(sizes.length<6);
  assert.deepEqual(sizes,[10,10,10,10,3]);assert.equal(new Set(ids).size,43);
});
test('repeated declines, quotation outcomes and live sharing each produce deduplicated history',async()=>{
  const f=fixture();const row={id:1,status:'searching',version:2,contractor_id:null,assigned_contractor_id:null,details:{bookingType:'long_term',customerQuotation:{id:'quote-1',status:'approved'}}};f.bookings.push(row);
  await f.notifications.mutation('/api/bookings/1','POST',{action:'decline'});
  await f.notifications.mutation('/api/bookings/1','POST',{action:'decline'});
  assert.equal(f.rows.length,3);
  row.version=4;await f.notifications.mutation('/api/bookings/1','POST',{action:'decline'});assert.equal(f.rows.length,4);
  row.contractor_id='worker';row.assigned_at='2026-12-08T10:00:00Z';
  await f.notifications.mutation('/api/bookings/1/location','POST',{});
  await f.notifications.mutation('/api/bookings/1/location','POST',{});
  assert.equal(f.rows.length,5);
});
test('verification submissions and payment events are recorded without document contents',async()=>{
  const f=fixture();f.documents.push({user_id:'worker',kind:'identification',fingerprint:'abc'});f.payments.push({id:'payment1',booking_id:7,status:'refund_requested'});
  const first=await f.notifications.list();assert.equal(first.counts.Verification,1);assert.equal(first.counts.Payments,1);
  await f.notifications.list();assert.equal(f.rows.length,2);
  f.documents[0].fingerprint='new';await f.notifications.list();assert.equal(f.rows.length,3);
  assert.equal(JSON.stringify(f.rows).includes('fingerprint'),false);
});
test('notification APIs require admin authentication and remain safely disabled before migration',async()=>{
  const api=createApi({db:{execute:()=>assert.fail('No database access expected')},adminKey:'admin'});
  const call=token=>new Promise(resolve=>api.emit('request',{method:'GET',url:'/api/admin/notifications',headers:{authorization:'Bearer '+token},socket:{remoteAddress:'127.0.0.1'}},{setHeader(){},writeHead(status){this.status=status;return this;},end(body){resolve({status:this.status,body:JSON.parse(body)});}}));
  assert.equal((await call('customer')).status,401);assert.equal((await call('admin')).body.enabled,false);
});
test('notification links follow their panel and feed refresh preserves read status and page size',()=>{
  assert.match(adminNotificationLink({section:'ServiceRequests',targetId:'58'}),/section=ServiceRequests.*#request-58$/);
  const previous={items:[{id:3,readAt:null},{id:2,readAt:null},{id:1,readAt:null}],hasMore:false};
  const result=mergeNotificationPage(previous,{items:[{id:4},{id:3,readAt:'read'}],hasMore:true},3);
  assert.deepEqual(result.items.map(item=>item.id),[4,3,2]);assert.equal(result.items[1].readAt,'read');assert.equal(result.hasMore,true);
});


test('quotation and assignment tabs paginate independently and link to current request panels',async()=>{
  const f=fixture();
  for(let id=1;id<=12;id++)f.bookings.push({id,status:'searching',details:{customerQuotation:{id:'quote-'+id,status:'approved'}}});
  for(let id=13;id<=25;id++){
    f.bookings.push({id,status:'accepted',contractor_id:'sample-worker',version:1,details:{}});
    await f.notifications.mutation('/api/bookings/'+id,'POST',{action:'accept'},{status:'accepted'});
  }
  const quotes=await f.notifications.list(null,'quotations');
  assert.equal(quotes.items.length,10);assert.equal(quotes.hasMore,true);
  assert.ok(quotes.items.every(item=>item.title.startsWith('Quotation ')));
  assert.equal((await f.notifications.list(quotes.items.at(-1).id,'quotations')).items.length,2);
  const assignments=await f.notifications.list(null,'assignments');
  assert.equal(assignments.items.length,10);assert.equal(assignments.hasMore,true);
  assert.ok(assignments.items.every(item=>item.section==='Orders'&&item.title.startsWith('Contractor accepted')));
  assert.equal((await f.notifications.list(assignments.items.at(-1).id,'assignments')).items.length,3);
  await assert.rejects(f.notifications.list(null,'invalid'),{status:400});
});
