import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createTeamWorkspace,
  publicBoardProjection
} from './team-workspace.mjs';

import {
  runTeamWorkspaceMigration
} from './migrations/team-workspace.mjs';

const projectId=
  '11111111-1111-4111-8111-111111111111';

const taskId=
  '22222222-2222-4222-8222-222222222222';

const memberId='a'.repeat(64);

const fixedNow=Date.parse('2026-12-17T10:00:00Z');

function fixture({
  jobs=[],
  due=[],
  rejectMail=false
}={}){
  const messages=[];
  const queued=new Map();
  const updates=[];
  const queries=[];

  const connection={
    async beginTransaction(){},
    async commit(){},
    async rollback(){},
    release(){},

    async query(sql){
      queries.push(sql);

      if(sql.includes('GET_LOCK')){
        return [[{acquired:1}]];
      }

      if(sql.includes('RELEASE_LOCK')){
        return [[{released:1}]];
      }

      assert.fail('Unexpected query: '+sql);
    },

    async execute(sql,args=[]){
      queries.push(sql);

      if(sql.includes(
        'SELECT * FROM team_projects WHERE id=?'
      )){
        return [[{
          id:projectId,
          title:'CRM Development',
          status:'active',
          time_zone:'UTC',
          version:1
        }]];
      }

      if(sql.includes(
        'FROM team_project_members pm JOIN users u'
      )){
        return [[{user_id:memberId}]];
      }

      if(sql.includes('INSERT INTO team_tasks')){
        return [{affectedRows:1}];
      }

      if(sql.includes('INSERT IGNORE INTO team_task_mail')){
        const [
          id,eventKey,task_id,recipient_id,
          assignment_version,event_type
        ]=args;

        if(!queued.has(eventKey)){
          queued.set(eventKey,{
            id,eventKey,task_id,recipient_id,
            assignment_version,event_type
          });
        }

        return [{affectedRows:1}];
      }

      if(sql.includes('FROM team_tasks t')&&
         sql.includes('JOIN users u')){
        return [due];
      }

      if(sql.includes('FROM team_task_mail m')&&
         sql.includes('m.delivery_status IN')){
        return [jobs];
      }

      if(sql.includes('UPDATE team_task_mail')){
        updates.push({sql,args});

        return [{affectedRows:1}];
      }

      assert.fail('Unexpected SQL: '+sql);
    }
  };

  const db={
    getConnection:async()=>connection
  };

  const transport={
    async sendMail(message){
      messages.push(message);

      if(rejectMail){
        throw Error('Simulated SMTP failure');
      }

      return {
        accepted:[message.to],
        rejected:[]
      };
    }
  };

  const workspace=createTeamWorkspace({
    db,
    transport,
    from:'sender@example.test',
    appUrl:'https://example.test/application',
    now:()=>fixedNow
  });

  return {
    workspace,
    messages,
    queued,
    updates,
    queries
  };
}

function job(overrides={}){
  return {
    id:'mail1',
    task_id:taskId,
    recipient_id:memberId,
    assignee_id:memberId,
    assignment_version:1,
    current_assignment_version:1,
    status:'scheduled',
    project_status:'active',
    event_type:'assigned',
    role:'team_member',
    blocked:0,
    attempts:0,
    email:'employee@example.test',
    name:'Developer',
    title:'Implement dashboard',
    project_title:'CRM Development',
    workDate:'2026-12-17',
    instructions:'Implement the assigned API.',
    ...overrides
  };
}

test('creating an assigned task queues its assignment email',async()=>{
  const f=fixture();

  const result=await f.workspace.admin({
    action:'saveTask',
    projectId,
    assigneeId:memberId,
    title:'Implement dashboard',
    instructions:'Complete API integration.',
    phase:'Development',
    workDate:'2026-12-17',
    status:'scheduled'
  });

  assert.ok(result.id);
  assert.equal(f.queued.size,1);

  const mail=[...f.queued.values()][0];

  assert.equal(mail.event_type,'assigned');
  assert.equal(mail.recipient_id,memberId);
  assert.equal(mail.task_id,result.id);
  assert.equal(mail.assignment_version,1);

  assert.equal(f.messages.length,0);
});

test('unassigned tasks never send assignment emails',async()=>{
  const f=fixture();

  await f.workspace.admin({
    action:'saveTask',
    projectId,
    assigneeId:null,
    title:'Unassigned work',
    workDate:'2026-12-18'
  });

  assert.equal(f.queued.size,0);
  assert.equal(f.messages.length,0);
});

test('assignment email contains task, project, date and application link',async()=>{
  const f=fixture({jobs:[job()]});

  await f.workspace.mailTick();

  assert.equal(f.messages.length,1);

  const message=f.messages[0];

  assert.equal(message.to,'employee@example.test');

  for(const content of [
    'CRM Development',
    'Implement dashboard',
    '2026-12-17',
    'Implement the assigned API.',
    'https://example.test/application'
  ]){
    assert.ok(message.text.includes(content));
  }

  assert.equal(f.updates.length,1);

  assert.match(
    f.updates[0].sql,
    /delivery_status='sent'/
  );

  assert.match(
    f.queries.at(-1),
    /RELEASE_LOCK/
  );
});

test('daily reminders use unique per-date assignment keys',async()=>{
  const f=fixture({
    due:[
      {
        id:taskId,
        assignee_id:memberId,
        assignment_version:1,
        workDate:'2026-12-17',
        time_zone:'UTC'
      },
      {
        id:'overdue-task',
        assignee_id:memberId,
        assignment_version:1,
        workDate:'2026-12-16',
        time_zone:'UTC'
      },
      {
        id:'future-task',
        assignee_id:memberId,
        assignment_version:1,
        workDate:'2026-12-18',
        time_zone:'UTC'
      }
    ]
  });

  await f.workspace.mailTick();
  await f.workspace.mailTick();

  assert.equal(f.queued.size,2);

  const types=[...f.queued.values()]
    .map(mail=>mail.event_type)
    .sort();

  assert.deepEqual(types,['due','overdue']);

  assert.ok(
    [...f.queued.keys()].every(
      key=>key.endsWith(':2026-12-17')
    )
  );
});

test('completed, cancelled, blocked and reassigned jobs never send stale email',async()=>{
  const f=fixture({
    jobs:[
      job({id:'completed',status:'completed'}),
      job({id:'cancelled',status:'cancelled'}),
      job({id:'blocked',blocked:1}),
      job({id:'archived',project_status:'archived'}),
      job({
        id:'reassigned',
        assignee_id:'b'.repeat(64)
      }),
      job({
        id:'old-version',
        current_assignment_version:2
      })
    ]
  });

  await f.workspace.mailTick();

  assert.equal(f.messages.length,0);
  assert.equal(f.updates.length,6);

  assert.ok(f.updates.every(update=>
    /delivery_status='cancelled'/.test(update.sql)
  ));
});

test('SMTP errors retry and eventually record failure without deleting tasks',async()=>{
  const f=fixture({
    rejectMail:true,
    jobs:[
      job({id:'retry-job',attempts:0}),
      job({id:'failed-job',attempts:4})
    ]
  });

  await f.workspace.mailTick();

  assert.equal(f.messages.length,2);
  assert.equal(f.updates.length,2);

  assert.equal(f.updates[0].args[0],'retry');
  assert.equal(f.updates[0].args[1],1);

  assert.equal(f.updates[1].args[0],'failed');
  assert.equal(f.updates[1].args[1],5);

  assert.ok(f.queries.every(sql=>
    !/\bDELETE FROM team_tasks\b/i.test(sql)
  ));
});

test('public Kanban never exposes email delivery history',()=>{
  const result=publicBoardProjection({
    projects:[{
      id:projectId,
      title:'CRM',
      status:'active',
      memberIds:[memberId]
    }],
    members:[{
      id:memberId,
      name:'Developer',
      shareEmail:false
    }],
    tasks:[{
      id:taskId,
      projectId,
      assigneeId:memberId,
      title:'Implement API',
      status:'scheduled',
      workDate:'2026-12-17',
      timeZone:'UTC',
      mailDelivery:{
        status:'failed',
        attempts:5
      }
    }]
  },{
    label:'Project Management',
    project_ids:[projectId],
    allow_email:false
  },fixedNow);

  assert.equal(result.tasks.length,1);
  assert.equal(result.tasks[0].mailDelivery,undefined);
});

test('migration 015 cannot be invoked directly without the startup connection',async()=>{
  await assert.rejects(
    runTeamWorkspaceMigration({
      getConnection(){
        assert.fail('Direct migration reached database.');
      }
    }),
    /backup-protected startup migration system/
  );
});