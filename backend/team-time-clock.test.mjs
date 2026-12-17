import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

import {
  createTeamTimeClock,
  teamClockProjectId,
  teamClockEntry
} from './team-time-clock.mjs';

import {
  validateTeamTimeClockSql,
  runTeamTimeClockMigration
} from './migrations/team-time-clock.mjs';

const projectId='11111111-1111-4111-8111-111111111111';

const taskId='22222222-2222-4222-8222-222222222222';

const user={
  id:'a'.repeat(64),
  role:'team_member',
  blocked:0
};

function fixture(){
  let entry=null;
  let stamp=Date.parse('2026-12-17T12:00:00Z');

  const calls=[];

  async function execute(sql,args=[]){
    calls.push(sql);

    if(sql.includes('SELECT version FROM schema_migrations')){
      return [[{version:'016_team_time_clock'}]];
    }

    if(sql.includes('FROM team_projects p')){
      return [args[0]===projectId&&args[1]===user.id
        ?[{
          id:projectId,
          title:'CRM Development',
          time_zone:'UTC'
        }]
        :[]];
    }

    if(sql.includes('FROM team_tasks')){
      return [args[0]===taskId&&args[1]===projectId&&args[2]===user.id
        ?[{
          id:taskId,
          title:'Develop dashboard',
          status:'scheduled'
        }]
        :[]];
    }

    if(sql.includes('WHERE open_user_id=?')){
      return [entry&&
        ['running','paused'].includes(entry.status)&&
        entry.user_id===args[0]
        ?[entry]:[]];
    }

    if(sql.includes('INSERT INTO team_time_entries')){
      const [
        id,user_id,project_id,task_id,subject,
        project_title,task_title,work_date,time_zone,
        started_at_ms,running_since_ms,created_at_ms,
        updated_at_ms
      ]=args;

      entry={
        id,user_id,project_id,task_id,subject,
        project_title,task_title,work_date,time_zone,
        started_at_ms,running_since_ms,created_at_ms,
        updated_at_ms,
        status:'running',
        elapsed_ms:0,
        stopped_at_ms:null,
        approved_at_ms:null
      };

      return [{affectedRows:1}];
    }

    if(sql.includes('WHERE id=? AND user_id=?')&&
       sql.includes('SELECT *')){
      return [entry&&entry.id===args[0]&&
        entry.user_id===args[1]?[entry]:[]];
    }

    if(sql.includes("SET status='approved'")){
      if(!entry||entry.id!==args[2]||
         entry.status!=='submitted'){
        return [{affectedRows:0}];
      }

      entry.status='approved';
      entry.approved_at_ms=args[0];

      return [{affectedRows:1}];
    }

    if(sql.includes('UPDATE team_time_entries')){
      const [
        status,elapsed_ms,running_since_ms,
        stopped_at_ms,updated_at_ms
      ]=args;

      Object.assign(entry,{
        status,
        elapsed_ms,
        running_since_ms,
        stopped_at_ms,
        updated_at_ms
      });

      return [{affectedRows:1}];
    }

    if(sql.includes('FROM team_time_entries t')){
      return [entry&&(!args.length||args[0]===entry.user_id)
        ?[entry]:[]];
    }

    if(sql.includes('FROM team_members m')){
      return [[{
        id:user.id,
        name:'Developer',
        email:'developer@example.test'
      }]];
    }

    assert.fail('Unexpected SQL: '+sql);
  }

  const db={
    execute,
    getConnection:async()=>({
      execute,
      beginTransaction:async()=>{},
      commit:async()=>{},
      rollback:async()=>{},
      release(){}
    })
  };

  return {
    clock:createTeamTimeClock(db,{
      now:()=>stamp
    }),
    calls,
    advance:ms=>{stamp+=ms;},
    get entry(){return entry;}
  };
}

const start={
  action:'start',
  projectId:'team-'+projectId,
  taskId,
  subject:'Develop dashboard',
  workDate:'2026-12-17',
  timeZone:'UTC'
};

test('internal timers use namespaced project IDs',()=>{
  assert.equal(
    teamClockProjectId('team-'+projectId),
    projectId
  );

  for(const invalid of ['1',projectId,null]){
    assert.throws(
      ()=>teamClockProjectId(invalid),
      {status:400}
    );
  }
});

test('employee timer preserves elapsed work through pause, resume and approval',async()=>{
  const f=fixture();

  const started=await f.clock.mutate(user,start);

  f.advance(60000);

  await f.clock.mutate(user,{
    action:'pause',
    id:started.id
  });

  f.advance(120000);

  assert.equal(
    (await f.clock.list(user)).entries[0].elapsedMs,
    60000
  );

  await f.clock.mutate(user,{
    action:'resume',
    id:started.id
  });

  f.advance(30000);

  await f.clock.mutate(user,{
    action:'stop',
    id:started.id
  });

  assert.equal(f.entry.elapsed_ms,90000);
  assert.equal(f.entry.status,'submitted');

  await f.clock.approve(started.id);

  const entry=(await f.clock.list(user)).entries[0];

  assert.equal(entry.status,'approved');
  assert.equal(entry.elapsedMs,90000);
  assert.equal(entry.projectId,'team-'+projectId);
  assert.equal(entry.taskTitle,'Develop dashboard');

  assert.ok(f.calls.every(sql=>
    !/\b(?:UPDATE|INSERT INTO|DELETE FROM)\s+(?:bookings|contractor_time_entries)\b/i.test(sql)
  ));
});

test('one open timer and assigned project ownership are enforced',async()=>{
  const f=fixture();

  const started=await f.clock.mutate(user,start);

  await assert.rejects(
    f.clock.mutate(user,start),
    {status:409}
  );

  const another={
    ...user,
    id:'b'.repeat(64)
  };

  await assert.rejects(
    f.clock.mutate(another,start),
    {status:403}
  );

  await assert.rejects(
    f.clock.mutate(another,{
      action:'stop',
      id:started.id
    }),
    {status:404}
  );

  assert.equal(
    (await f.clock.list(another)).entries.length,
    0
  );

  await assert.rejects(
    f.clock.approve(started.id),
    {status:409}
  );
});

test('contractor and customer accounts cannot use internal time tracking',async()=>{
  const f=fixture();

  for(const role of ['contractor','customer']){
    await assert.rejects(
      f.clock.list({...user,role}),
      {status:403}
    );

    await assert.rejects(
      f.clock.mutate({...user,role},start),
      {status:403}
    );
  }

  assert.equal(f.calls.length,0);
});

test('time clock migration creates only its new independent table',async()=>{
  const sql=await readFile(
    new URL(
      './migrations/016_team_time_clock.review.sql',
      import.meta.url
    ),
    'utf8'
  );

  assert.match(
    validateTeamTimeClockSql(sql),
    /^CREATE TABLE IF NOT EXISTS team_time_entries/
  );

  for(const unsafe of [
    'DROP TABLE users',
    'TRUNCATE TABLE bookings',
    'DELETE FROM contractor_time_entries',
    'ALTER TABLE users DROP COLUMN role'
  ]){
    assert.throws(
      ()=>validateTeamTimeClockSql(sql+'\n'+unsafe+';')
    );
  }

  await assert.rejects(
    runTeamTimeClockMigration({}),
    /reviewed startup migration system/
  );
});