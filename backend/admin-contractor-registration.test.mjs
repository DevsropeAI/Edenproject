import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {createApi} from './server.mjs';

const body={name:'Example Contractor',email:'contractor@example.test',phone:'+1 202 555 0147',password:'example-passphrase',
  service:'Snow Removal',serviceIds:['lawn'],workPin:{latitude:31.5,longitude:74.3}};
function setup({failService=false}={}) {
  let account=null,pin=null,additional=[];
  const catalog=[{id:'snow',title:'Snow Removal'},{id:'lawn',title:'Lawn Mowing'}];
  const db={execute:async(sql,args=[])=>{
    if(sql.includes('FROM services'))return [catalog];
    if(sql.includes('SELECT * FROM users WHERE email'))return [account&&account.email===args[0]?[account]:[]];
    if(sql.includes('SELECT id FROM users WHERE id=? AND email=?'))return [account?.id===args[0]&&account.email===args[1]?[account]:[]];
    if(sql.includes('INSERT INTO users')){
      const [id,email,password,name,phone,role,customer,contractor,area,service]=args;
      account={id,email,password,name,phone,role,customer,contractor,area,service,blocked:0};
      return [{affectedRows:1}];
    }
    if(sql.startsWith('DELETE FROM sessions')||sql.startsWith('INSERT INTO sessions'))return [{affectedRows:1}];
    if(sql==='SELECT * FROM users ORDER BY name'||sql.includes('SELECT users.*'))return [account?[account]:[]];
    return [[]];
  },getConnection:async()=>{
    let candidate=null,selected=[],location=null;
    return {beginTransaction:async()=>{},release(){},rollback:async()=>{},commit:async()=>{account=candidate;additional=selected;pin=location;},execute:async(sql,args)=>{
      if(sql.startsWith('SELECT id FROM services'))return [catalog.filter(row=>row.id===args[0])];
      if(sql.includes('INSERT INTO users')){
        if(account?.email===args[1])throw Object.assign(new Error('Duplicate'),{code:'ER_DUP_ENTRY'});
        const [id,email,password,name,phone,role,customer,contractor,area,service]=args;
        candidate={id,email,password,name,phone,role,customer,contractor,area,service,blocked:0};
      }else if(sql.includes('INSERT INTO contractor_services')){
        if(failService)throw Object.assign(new Error('Service write failed'),{status:503});
        selected.push(args[1]);
      }else if(sql.includes('INSERT INTO preferences'))location=JSON.parse(args[1]).workPin;
      else assert.fail(sql);
      return [{affectedRows:1}];
    }};
  }};
  const api=createApi({db,adminKey:'example-admin',servicesPricing:true,
    phoneVerification:{send:()=>assert.fail('No SMS should be sent'),check:()=>assert.fail('No SMS code should be checked')}});
  async function request(path,input,token='example-admin'){
    const req=Readable.from([Buffer.from(JSON.stringify(input))]);
    Object.assign(req,{method:'POST',url:path,headers:{authorization:'Bearer '+token},socket:{remoteAddress:'127.0.0.1'}});
    return new Promise(resolve=>api.emit('request',req,{setHeader(){},writeHead(status){this.status=status;return this;},end(text){resolve({status:this.status,data:JSON.parse(text)});}}));
  }
  return {request,get account(){return account;},get pin(){return pin;},get additional(){return additional;}};
}
test('admin creates a contractor without SMS and the contractor signs in normally',async()=>{
  const f=setup();assert.equal((await f.request('/api/admin/contractors',body)).status,200);
  assert.notEqual(f.account.password,body.password);assert.equal(f.account.role,'contractor');assert.equal(f.account.customer,0);
  assert.deepEqual(f.additional,['lawn']);assert.deepEqual(f.pin,body.workPin);
  const login=await f.request('/api/auth/login',{email:body.email,password:body.password},'');
  assert.equal(login.status,200);assert.equal(login.data.user.role,'contractor');assert.equal(typeof login.data.token,'string');
  assert.equal(login.data.user.password,undefined);
  assert.equal((await f.request('/api/admin/contractors',body)).status,409);
});
test('admin creation enforces authorization and input validation',async()=>{
  assert.equal((await setup().request('/api/admin/contractors',body,'contractor-token')).status,401);
  for(const change of [{name:''},{email:'invalid'},{password:'short'},{phone:'invalid'},{workPin:{latitude:91,longitude:0}},{service:'Not available'},{serviceIds:['missing']},{role:'customer'}]){
    const f=setup();assert.equal((await f.request('/api/admin/contractors',{...body,...change})).status,400);assert.equal(f.account,null);
  }
});
test('an admin can register a materials-only supplier without a service assignment',async()=>{
  const f=setup();
  const {service,serviceIds,workPin,...account}=body;
  assert.equal((await f.request('/api/admin/contractors',{...account,supplierOnly:true})).status,200);
  assert.equal(f.account.service,'');
  assert.deepEqual(f.additional,[]);
  assert.equal((await setup().request('/api/auth/register',{...account,role:'contractor',supplierOnly:true},'')).status,400);
});
test('retrying the same contractor registration returns the original account',async()=>{
  const f=setup();
  const input={...body,registrationId:'a'.repeat(64)};
  const first=await f.request('/api/admin/contractors',input);
  const retry=await f.request('/api/admin/contractors',input);
  assert.equal(first.status,200);
  assert.deepEqual(retry,first);
  assert.equal((await f.request('/api/admin/contractors',{...input,registrationId:'b'.repeat(64)})).status,409);
});
test('partial registration rolls back and normal public SMS validation stays in place',async()=>{
  const f=setup({failService:true});assert.equal((await f.request('/api/admin/contractors',body)).status,503);assert.equal(f.account,null);
  const publicRequest=await setup().request('/api/auth/register',{...body,role:'contractor'},'');
  assert.equal(publicRequest.status,400);
});

test('deleting a contractor revokes access and retains their linked records',async()=>{
  const statements=[];
  const connection={beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>{},release(){},
    execute:async(sql)=>{
      statements.push(sql);
      if(sql.startsWith('SELECT'))return [[{contractor:1,contractor_archived_at:null}]];
      return [{affectedRows:1}];
    }};
  const api=createApi({db:{execute:async()=>assert.fail('Unexpected query'),getConnection:async()=>connection},
    adminKey:'example-admin',contractorArchive:true});
  const run=token=>new Promise(resolve=>api.emit('request',{
    method:'DELETE',url:'/api/admin/contractors/'+'a'.repeat(64),headers:{authorization:'Bearer '+token}
  },{setHeader(){},writeHead(status){this.status=status;return this;},end(){resolve(this.status);}}));
  assert.equal(await run('other'),401);
  assert.equal(statements.length,0);
  assert.equal(await run('example-admin'),200);
  assert.deepEqual(statements.map(sql=>sql.trim().split(/\s+/).slice(0,3).join(' ')),[
    'SELECT contractor,contractor_archived_at FROM','UPDATE users SET','DELETE FROM sessions','DELETE FROM password_resets'
  ]);
});
