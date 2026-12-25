import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {scryptSync} from 'node:crypto';
import {createApi} from './server.mjs';

const id='a'.repeat(64);
const oldEmail='old@example.test';
const newEmail='new@example.test';
const oldPassword='old-password-example';
const newPassword='new-password-example';

function hash(password){
  const salt='example-test-salt';
  return salt+':'+scryptSync(password,salt,64).toString('hex');
}

function setup({contractor=1,duplicate=false,missing=false,failSessions=false}={}){
  let account={
    id,email:oldEmail,password:hash(oldPassword),
    contractor,customer:0,role:'contractor',
    name:'Example Contractor',blocked:0
  };

  let sessions=2;
  let resets=1;
  let connections=0;
  let rollbacks=0;
  let releases=0;

  const db={
    execute:async(sql,args)=>{
      if(sql.includes('SELECT * FROM users WHERE email')){
        return [account.email===args[0]?[account]:[]];
      }

      if(sql.startsWith('DELETE FROM sessions')){
        return [{affectedRows:0}];
      }

      if(sql.startsWith('INSERT INTO sessions')){
        sessions++;
        return [{affectedRows:1}];
      }

      assert.fail('Unexpected query: '+sql);
    },

    getConnection:async()=>{
      connections++;

      let draft={...account};
      let nextSessions=sessions;
      let nextResets=resets;

      return {
        beginTransaction:async()=>{},
        commit:async()=>{
          account=draft;
          sessions=nextSessions;
          resets=nextResets;
        },
        rollback:async()=>{rollbacks++;},
        release:()=>{releases++;},

        execute:async(sql,args)=>{
          if(sql.startsWith('SELECT id,email,contractor')){
            return [missing||args[0]!==id?[]:[draft]];
          }

          if(sql.startsWith('UPDATE users SET email=')){
            if(duplicate){
              throw Object.assign(new Error('Duplicate'),{
                code:'ER_DUP_ENTRY'
              });
            }

            draft.email=args[0];

            if(sql.includes('password=?')){
              draft.password=args[1];
            }

            return [{affectedRows:1}];
          }

          if(sql.startsWith('DELETE FROM sessions')){
            if(failSessions){
              throw Object.assign(new Error('Session failure'),{
                status:503
              });
            }

            nextSessions=0;
            return [{affectedRows:1}];
          }

          if(sql.startsWith('DELETE FROM password_resets')){
            nextResets=0;
            return [{affectedRows:1}];
          }

          assert.fail('Unexpected transaction query: '+sql);
        }
      };
    }
  };

  const api=createApi({db,adminKey:'example-admin'});

  async function request(path,body,token='example-admin',method='POST'){
    const req=Readable.from([Buffer.from(JSON.stringify(body))]);

    Object.assign(req,{
      method,url:path,
      headers:{authorization:'Bearer '+token},
      socket:{remoteAddress:'127.0.0.1'}
    });

    return new Promise(resolve=>api.emit('request',req,{
      setHeader(){},
      writeHead(status){this.status=status;return this;},
      end(text){
        resolve({status:this.status,data:JSON.parse(text)});
      }
    }));
  }

  return {
    request,
    update:(body,token,method)=>request(
      '/api/admin/contractors/'+id+'/credentials',
      body,token,method
    ),
    get account(){return account;},
    get sessions(){return sessions;},
    get resets(){return resets;},
    get connections(){return connections;},
    get rollbacks(){return rollbacks;},
    get releases(){return releases;}
  };
}

test('admin can change email without changing password',async()=>{
  const f=setup();
  const original=f.account.password;

  const result=await f.update({
    email:' NEW@EXAMPLE.TEST '
  });

  assert.equal(result.status,200);
  assert.equal(result.data.email,newEmail);
  assert.equal(f.account.email,newEmail);
  assert.equal(f.account.password,original);
  assert.equal(f.account.id,id);
  assert.equal(f.sessions,0);
  assert.equal(f.resets,0);
  assert.equal(f.releases,1);

  assert.equal((await f.request('/api/auth/login',{
    email:newEmail,password:oldPassword
  },'')).status,200);

  assert.equal((await f.request('/api/auth/login',{
    email:oldEmail,password:oldPassword
  },'')).status,401);
});

test('admin can reset password and old credentials stop working',async()=>{
  const f=setup();

  const result=await f.update({
    email:oldEmail,password:newPassword
  });

  assert.equal(result.status,200);
  assert.notEqual(f.account.password,newPassword);
  assert.equal(result.data.password,undefined);
  assert.equal(f.sessions,0);
  assert.equal(f.resets,0);

  assert.equal((await f.request('/api/auth/login',{
    email:oldEmail,password:newPassword
  },'')).status,200);

  assert.equal((await f.request('/api/auth/login',{
    email:oldEmail,password:oldPassword
  },'')).status,401);
});

test('email and password can be changed together',async()=>{
  const f=setup();

  assert.equal((await f.update({
    email:newEmail,password:newPassword
  })).status,200);

  assert.equal((await f.request('/api/auth/login',{
    email:newEmail,password:newPassword
  },'')).status,200);

  assert.equal(f.account.id,id);
});

test('non-admin cannot change contractor credentials',async()=>{
  const f=setup();

  assert.equal((await f.update({
    email:newEmail,password:newPassword
  },'invalid-admin')).status,401);

  assert.equal(f.connections,0);
  assert.equal(f.account.email,oldEmail);
});

test('invalid input is rejected before database mutation',async()=>{
  const f=setup();

  for(const body of [
    {email:'invalid'},
    {email:newEmail,password:'short'},
    {email:newEmail,password:null},
    {email:newEmail,password:''},
    {email:newEmail,password:'x'.repeat(257)}
  ]){
    assert.equal((await f.update(body)).status,400);
  }

  assert.equal(f.connections,0);
});

test('duplicate email rolls back the transaction',async()=>{
  const f=setup({duplicate:true});

  assert.equal((await f.update({
    email:newEmail,password:newPassword
  })).status,409);

  assert.equal(f.account.email,oldEmail);
  assert.equal(f.sessions,2);
  assert.equal(f.resets,1);
  assert.equal(f.rollbacks,1);
  assert.equal(f.releases,1);
});

test('customer-only and missing accounts cannot be modified',async()=>{
  for(const options of [{contractor:0},{missing:true}]){
    const f=setup(options);

    assert.equal((await f.update({
      email:newEmail
    })).status,404);

    assert.equal(f.account.email,oldEmail);
  }
});

test('unchanged credentials preserve sessions',async()=>{
  const f=setup();

  const result=await f.update({email:oldEmail});

  assert.equal(result.status,200);
  assert.equal(result.data.updated,false);
  assert.equal(f.sessions,2);
  assert.equal(f.resets,1);
});

test('session revocation failure rolls back credential changes',async()=>{
  const f=setup({failSessions:true});
  const original=f.account.password;

  assert.equal((await f.update({
    email:newEmail,password:newPassword
  })).status,503);

  assert.equal(f.account.email,oldEmail);
  assert.equal(f.account.password,original);
  assert.equal(f.sessions,2);
  assert.equal(f.resets,1);
  assert.equal(f.rollbacks,1);
});

test('credentials endpoint rejects unsupported methods',async()=>{
  const f=setup();

  assert.equal((await f.update(
    {email:newEmail},'example-admin','GET'
  )).status,405);

  assert.equal(f.connections,0);
});