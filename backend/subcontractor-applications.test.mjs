import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createSubcontractorApplications,
  validateSubcontractorApplication
} from './subcontractor-applications.mjs';

import {
  runTeamDeadlinesApplicationsMigration,
  validateApplicationsSql
} from './migrations/team-deadlines-applications.mjs';

import {
  teamTaskCategory,
  teamOverdueDays
} from './team-workspace.mjs';

import {createApi} from './server.mjs';

const body={
  name:'Sample Applicant',
  email:'Applicant@example.test',
  serviceIds:['roof','paint']
};

const appId='11111111-1111-4111-8111-111111111111';

function fixture(){
  const calls=[];
  const records=new Set();

  const db={
    async execute(sql,args=[]){
      sql=sql.trim();

      calls.push({sql,args});

      if(sql.startsWith('SELECT id,title FROM services')){
        return [[
          {id:'roof',title:'Roofing'},
          {id:'paint',title:'Painting'}
        ]];
      }

      if(sql.startsWith('INSERT INTO subcontractor_applications')){
        if(records.has(args[1])){
          throw Object.assign(Error('Duplicate'),{
            code:'ER_DUP_ENTRY'
          });
        }

        records.add(args[1]);

        return [{affectedRows:1}];
      }

      if(sql.startsWith('SELECT id,name,email')){
        return [[{
          id:appId,
          name:body.name,
          email:'applicant@example.test',
          phone:null,
          services:JSON.stringify([{id:'roof',title:'Roofing'}]),
          status:'new',
          created_at_ms:0,
          updated_at_ms:0
        }]];
      }

      if(sql.startsWith('SELECT id FROM subcontractor_applications')){
        return [[{id:appId}]];
      }

      if(sql.startsWith('UPDATE subcontractor_applications')){
        return [{affectedRows:1}];
      }

      assert.fail('Unexpected SQL: '+sql);
    }
  };

  return {
    db,calls,records,
    service:createSubcontractorApplications(db)
  };
}

test('signup requires name, email and services; phone is optional',()=>{
  const result=validateSubcontractorApplication(body);

  assert.equal(result.phone,null);
  assert.equal(result.email,'applicant@example.test');
  assert.deepEqual(result.serviceIds,['paint','roof']);

  assert.throws(
    ()=>validateSubcontractorApplication({...body,name:''}),
    {status:400}
  );

  assert.throws(
    ()=>validateSubcontractorApplication({...body,email:'bad'}),
    {status:400}
  );

  assert.throws(
    ()=>validateSubcontractorApplication({...body,serviceIds:[]}),
    {status:400}
  );

  assert.throws(
    ()=>validateSubcontractorApplication({...body,phone:'abc'}),
    {status:400}
  );
});

test('applications use active services and never create login accounts',async()=>{
  const f=fixture();

  assert.deepEqual(
    await f.service.submit(body),
    {received:true}
  );

  assert.deepEqual(
    await f.service.submit({...body,serviceIds:['paint','roof']}),
    {received:true}
  );

  assert.equal(f.records.size,1);

  const insert=f.calls.find(q=>
    q.sql.startsWith('INSERT INTO subcontractor_applications')
  );

  assert.equal(insert.args[4],null);

  assert.deepEqual(
    JSON.parse(insert.args[5]),
    [
      {id:'paint',title:'Painting'},
      {id:'roof',title:'Roofing'}
    ]
  );

  assert.ok(f.calls.every(q=>
    !/\b(?:INSERT INTO users|UPDATE users)\b/i.test(q.sql)
  ));

  await assert.rejects(
    f.service.submit({...body,serviceIds:['inactive']}),
    {status:400}
  );
});

test('application management requires admin authorization',async()=>{
  const f=fixture();

  const server=createApi({
    db:f.db,
    adminKey:'test-secret'
  });

  await new Promise(resolve=>
    server.listen(0,'127.0.0.1',resolve)
  );

  try{
    const root='http://127.0.0.1:'+server.address().port;

    const denied=await fetch(
      root+'/api/admin/subcontractor-applications'
    );

    assert.equal(denied.status,401);

    const submitted=await fetch(
      root+'/api/subcontractor-applications',
      {
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify(body)
      }
    );

    assert.equal(submitted.status,200);
    assert.deepEqual(await submitted.json(),{received:true});

    const listed=await fetch(
      root+'/api/admin/subcontractor-applications',
      {
        headers:{Authorization:'Bearer test-secret'}
      }
    );

    assert.equal(listed.status,200);

    assert.equal(
      (await listed.json()).items[0].email,
      'applicant@example.test'
    );

    const updated=await fetch(
      root+'/api/admin/subcontractor-applications',
      {
        method:'POST',
        headers:{
          Authorization:'Bearer test-secret',
          'Content-Type':'application/json'
        },
        body:JSON.stringify({
          id:appId,
          status:'contacted'
        })
      }
    );

    assert.equal(updated.status,200);
  }finally{
    await new Promise(resolve=>server.close(resolve));
  }
});

test('deadline is independent of assigned date',()=>{
  const task={
    status:'scheduled',
    workDate:'2026-12-17',
    dueDate:'2026-12-19',
    timeZone:'America/Toronto'
  };

  assert.equal(
    teamTaskCategory(task,Date.parse('2026-12-18T15:00:00Z')),
    'today'
  );

  assert.equal(
    teamOverdueDays(task,Date.parse('2026-12-19T15:00:00Z')),
    0
  );

  assert.equal(
    teamOverdueDays(task,Date.parse('2026-12-20T15:00:00Z')),
    1
  );

  assert.equal(
    teamOverdueDays(task,Date.parse('2026-12-21T15:00:00Z')),
    2
  );

  assert.equal(
    teamTaskCategory(
      {...task,status:'in_progress'},
      Date.parse('2026-12-21T15:00:00Z')
    ),
    'overdue'
  );

  assert.equal(
    teamOverdueDays(
      {...task,status:'completed'},
      Date.parse('2026-12-21T15:00:00Z')
    ),
    0
  );
});

test('new migration requires the reviewed startup connection',async()=>{
  await assert.rejects(
    runTeamDeadlinesApplicationsMigration({}),
    /reviewed startup/
  );

  assert.throws(
    ()=>validateApplicationsSql('DROP TABLE users;'),
    /Unsafe/
  );
});