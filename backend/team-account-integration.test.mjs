import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {createApi} from './server.mjs';
import {createTeamWorkspace} from './team-workspace.mjs';

function fixture(){
  let account=null;
  let member=null;

  const sessions=new Map();

  const db={
    async execute(sql,args=[]){
      if(sql.includes('SELECT * FROM users WHERE email')){
        return [
          account&&account.email===args[0]?[account]:[]
        ];
      }

      if(sql.includes('SELECT users.* FROM sessions')){
        return [
          account&&!account.blocked&&
          sessions.get(args[0])===account.id
            ?[account]:[]
        ];
      }

      if(sql.startsWith('DELETE FROM sessions WHERE expires')){
        return [{affectedRows:0}];
      }

      if(sql.startsWith('DELETE FROM sessions WHERE token')){
        sessions.delete(args[0]);

        return [{affectedRows:1}];
      }

      if(sql.startsWith('INSERT INTO sessions')){
        sessions.set(args[0],args[1]);

        return [{affectedRows:1}];
      }

      if(sql.includes('SELECT job_title,department FROM team_members')){
        return [member&&args[0]===account?.id?[member]:[]];
      }

      if(sql.includes('FROM team_projects p')){
        return [[]];
      }

      if(sql.includes('FROM team_tasks t')){
        return [[]];
      }

      return [[]];
    },

    async getConnection(){
      let pendingAccount=null;
      let pendingMember=null;

      return {
        beginTransaction:async()=>{},
        rollback:async()=>{},
        release(){},

        async commit(){
          account=pendingAccount;
          member=pendingMember;
        },

        async execute(sql,args){
          if(sql.includes('INSERT INTO users')){
            if(account){
              throw Object.assign(
                Error('Duplicate email'),
                {code:'ER_DUP_ENTRY'}
              );
            }

            const [
              id,email,password,name,phone
            ]=args;

            pendingAccount={
              id,email,password,name,phone,
              role:'team_member',
              customer:0,
              contractor:0,
              area:'',
              service:'',
              blocked:0
            };

            return [{affectedRows:1}];
          }

          if(sql.includes('INSERT INTO team_members')){
            pendingMember={
              user_id:args[0],
              job_title:args[1],
              department:args[2],
              share_email:args[3]
            };

            return [{affectedRows:1}];
          }

          assert.fail(sql);
        }
      };
    }
  };

  const workspace=createTeamWorkspace({db});

  const api=createApi({
    db,
    teamWorkspace:workspace,
    adminKey:'team-admin-test'
  });

  async function request(
    method,
    path,
    body,
    token=''
  ){
    const req=Readable.from(
      body===undefined
        ?[]
        :[Buffer.from(JSON.stringify(body))]
    );

    Object.assign(req,{
      method,
      url:path,
      headers:{
        authorization:'Bearer '+token
      },
      socket:{
        remoteAddress:'127.0.0.1'
      }
    });

    return new Promise(resolve=>
      api.emit('request',req,{
        setHeader(){},
        writeHead(status){
          this.status=status;
          return this;
        },
        end(text){
          resolve({
            status:this.status,
            data:text?JSON.parse(text):null
          });
        }
      })
    );
  }

  return {
    request,
    get account(){return account;}
  };
}

const profile={
  action:'createMember',
  name:'Internal Developer',
  email:'employee@example.test',
  password:'example-secure-password',
  phone:'',
  jobTitle:'Software Developer',
  department:'Development',
  shareEmail:false
};

test('admin creates an independent employee who signs in with existing login',async()=>{
  const f=fixture();

  const created=await f.request(
    'POST',
    '/api/admin/team',
    profile,
    'team-admin-test'
  );

  assert.equal(created.status,200);

  assert.equal(f.account.role,'team_member');
  assert.equal(f.account.contractor,0);
  assert.equal(f.account.customer,0);

  assert.notEqual(
    f.account.password,
    profile.password
  );

  const login=await f.request(
    'POST',
    '/api/auth/login',
    {
      email:profile.email,
      password:profile.password
    }
  );

  assert.equal(login.status,200);
  assert.equal(login.data.user.role,'team_member');
  assert.equal(login.data.user.password,undefined);

  assert.ok(
    login.data.user.roles.includes('team_member')
  );

  const token=login.data.token;

  const me=await f.request(
    'GET','/api/auth/me',undefined,token
  );

  assert.equal(me.status,200);
  assert.equal(me.data.role,'team_member');

  const workspace=await f.request(
    'GET','/api/contractor-workspace',
    undefined,token
  );

  assert.equal(workspace.status,200);
  assert.deepEqual(workspace.data.records,[]);

  const employeeProfile=await f.request(
    'GET','/api/team-profile',undefined,token
  );

  assert.equal(employeeProfile.status,200);

  assert.equal(
    employeeProfile.data.jobTitle,
    'Software Developer'
  );

  assert.equal(employeeProfile.data.password,undefined);

  for(const path of [
    '/api/bookings',
    '/api/contractor-public-profile',
    '/api/contractor-onboarding',
    '/api/contractor/work-location',
    '/api/payments'
  ]){
    assert.equal(
      (await f.request(
        'GET',path,undefined,token
      )).status,
      403,
      path
    );
  }

  assert.equal(
    (await f.request(
      'GET','/api/admin/team',undefined,token
    )).status,
    401
  );

  assert.equal(
    (await f.request(
      'POST','/api/auth/logout',{},token
    )).status,
    200
  );

  assert.equal(
    (await f.request(
      'GET','/api/auth/me',undefined,token
    )).status,
    401
  );
});

test('team account creation and publication require admin authentication',async()=>{
  const f=fixture();

  assert.equal(
    (await f.request(
      'POST','/api/admin/team',profile
    )).status,
    401
  );

  assert.equal(f.account,null);

  assert.equal(
    (await f.request(
      'GET','/api/admin/project-management'
    )).status,
    401
  );

  assert.equal(
    (await f.request(
      'GET','/api/admin/team-time-clock'
    )).status,
    401
  );
});