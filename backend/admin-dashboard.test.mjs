import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApi } from './server.mjs';
import {marketplace} from './marketplace.mjs';
import {quotationLink} from '../admin/app/quotation-link.mjs';
import {assignLongTerm} from './long-term-dispatch.mjs';

test('quotation links open the dedicated quotation panel and focus its request',()=>{
  for(const [bookingType,section] of [['one_time','Quotations'],['long_term','Quotations']]) {
    const link=new URL(quotationLink({bookingId:58,bookingType}),'https://admin.example.test');
    assert.equal(link.searchParams.get('section'),section);
    assert.equal(link.searchParams.get('search'),'#58');
    assert.equal(link.hash,'#quotation-58');
  }
});

test('requests stay in their origin queue until assigned and return there when declined',async()=>{
  for(const bookingType of ['one_time','long_term']) {
    const worker={id:'a'.repeat(64),role:'contractor'};
    const row={id:58,status:'searching',version:0,customer_id:'owner',contractor_id:null,assigned_contractor_id:null,dispatch_status:'pending_admin',
      details:{bookingType,service:'snow',property:{id:1},customerQuotation:{status:'pending'}}};
    const dashboard=async()=> (await request('/api/admin/dashboard',async sql=>{
      if(sql.includes('u.name AS customer_name'))return [bookingType==='long_term'&&!row.assigned_contractor_id?[row]:[]];
      if(sql.includes('FROM bookings'))return [[row]];
      return [[]];
    },{servicesPricing:true})).body;
    const queue=bookingType==='long_term'?'LongTermJobs':'OneTimeJobs';
    for(const status of ['pending','rejected','approved']) {
      row.details.customerQuotation.status=status;
      const data=await dashboard();assert.equal(data[queue].length,1);assert.equal(data.Orders.length,0);
    }
    const connection={beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>{},release(){},execute:async(sql,args)=>{
      if(sql.startsWith('SELECT * FROM bookings'))return [[structuredClone(row)]];
      if(sql.startsWith('SELECT id FROM users'))return [[{id:worker.id}]];
      if(sql.startsWith('DELETE FROM declined_jobs'))return [{affectedRows:1}];
      assert.match(sql,/assigned_contractor_id IS NULL/);
      assert.equal(args.at(-1),row.version);
      row.details=JSON.parse(args[0]);row.assigned_contractor_id=args[1];row.dispatch_status='assigned';row.version++;
      return [{affectedRows:1}];
    }};
    for(let cycle=0;cycle<3;cycle++) {
      await assignLongTerm({getConnection:async()=>connection},58,{action:'assign',contractorId:worker.id});
      const assigned=await dashboard();assert.equal(assigned[queue].length,0);assert.equal(assigned.Orders.length,1);
      await marketplace({method:'POST',path:'/api/bookings/58',user:worker,read:async()=>({action:'decline'}),first:async()=>structuredClone(row),
        run:async(sql,...args)=>{assert.match(sql,/assigned_contractor_id = NULL/);assert.equal(args.at(-1),row.version);row.dispatch_status=args[0];row.assigned_contractor_id=null;row.version++;return {affectedRows:1};}});
      const returned=await dashboard();assert.equal(returned[queue].length,1);assert.equal(returned.Orders.length,0);
    }
  }
});

async function request(path, execute, options = {}, token = 'test-admin') {
  const server = createApi({ db: { execute }, adminKey: 'test-admin', ...options });
  return new Promise(resolve => server.emit('request', {
    method: 'GET', url: path, headers: { authorization: `Bearer ${token}` },
    socket: { remoteAddress: '127.0.0.1' },
  }, {
    setHeader() {}, writeHead(status) { this.status = status; return this; },
    end(value) { resolve({ status: this.status, body: JSON.parse(value) }); },
  }));
}

test('dashboard retires category dispatch while retaining the map and compatibility key', async () => {
  const response = await request('/api/admin/dashboard', async sql => {
    assert.doesNotMatch(sql, /dispatch_status = 'pending_admin'/);
    return [[]];
  }, { largeJobsDispatch: true });
  assert.equal(response.status, 200);
  assert.deepEqual(response.body.LargeJobs, []);
  assert.ok(Object.hasOwn(response.body, 'Map'));
});

test('admin map remains available without pricing enabled and still requires admin authentication', async () => {
  const execute = async () => [[]];
  const response = await request('/api/admin/map', execute);
  assert.equal(response.status, 200);
  assert.deepEqual(response.body.markers, []);
  assert.equal((await request('/api/admin/map', execute, {}, 'incorrect')).status, 401);
});

test('long-term admin queue is driven by booking arrangement, not service category', async () => {
  const response=await request('/api/admin/dashboard',async sql=>{
    if(sql.includes('u.name AS customer_name')){
      assert.match(sql,/bookingType/);
      assert.doesNotMatch(sql,/service_category/);
      return [[{id:9,dispatch_status:'pending_admin',customer_name:'Customer',customer_email:'customer@example.test',details:{bookingType:'long_term',service:'custom',serviceTitle:'Window Cleaning',property:{address:'Street, City',measurements:{walkway:'long'}},total:84.75,scheduledDate:'2026-12-01',notes:'Instructions'}}]];
    }
    return [[]];
  },{servicesPricing:true,largeJobsDispatch:true});
  assert.equal(response.status,200);
  assert.equal(response.body.LongTermJobs[0].title,'Window Cleaning #9');
  assert.equal(response.body.LongTermJobs[0].notes,'Instructions');
  assert.deepEqual(response.body.LargeJobs,[]);
});
