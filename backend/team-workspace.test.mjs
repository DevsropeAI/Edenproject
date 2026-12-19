import test from 'node:test';
import assert from 'node:assert/strict';

import {
  validateTeamDate,
  validateTeamZone,
  teamLocalTime,
  teamTaskCategory,
  publicBoardProjection,
  createTeamWorkspace
} from './team-workspace.mjs';

test('team completion requires the current project member assigned to the task', async () => {
  const projectId = 'b8306ef5-2e95-4fc4-ade7-27a5087231cd';
  const taskId = 'cd531f92-0560-45d4-9173-e8bf86bdae40';
  const owner = 'a'.repeat(64);
  let writes = 0;
  const connection = {
    beginTransaction: async () => {},
    commit: async () => {},
    rollback: async () => {},
    release() {},
    execute: async (sql, args) => {
      if (sql.includes('FROM team_projects')) return [[{status: 'active'}]];
      if (sql.includes('FROM team_tasks')) {
        assert.match(sql, /JOIN team_project_members/);
        assert.match(sql, /t\.assignee_id=\?/);
        return [args[2] === owner ? [{id: taskId, status: 'in_progress'}] : []];
      }
      assert.match(sql, /UPDATE team_tasks/);
      assert.equal(args[0], 'completed');
      assert.deepEqual(args.slice(-2), [taskId, owner]);
      writes += 1;
      return [{affectedRows: 1}];
    },
  };
  const workspace = createTeamWorkspace({db: {getConnection: async () => connection}});
  await assert.rejects(workspace.progress({id: owner, role: 'customer'}, projectId, taskId, 'completed'), {status: 403});
  await assert.rejects(workspace.progress({id: 'b'.repeat(64), role: 'team_member'}, projectId, taskId, 'completed'), {status: 404});
  assert.equal(writes, 0);
  assert.equal((await workspace.progress({id: owner, role: 'team_member'}, projectId, taskId, 'completed')).status, 'completed');
  assert.equal(writes, 1);
});

test('validates calendar dates without changing their time zone',()=>{
  assert.equal(validateTeamDate('2026-12-18'),'2026-12-18');
  assert.equal(validateTeamDate('2028-02-29'),'2028-02-29');

  for(const date of [
    '2026-02-30',
    '2026-13-01',
    '2026-12-18T00:00:00Z',
    '',
    null
  ]){
    assert.throws(()=>validateTeamDate(date),{status:400});
  }
});

test('validates IANA project time zones',()=>{
  assert.equal(validateTeamZone('America/Toronto'),'America/Toronto');
  assert.throws(()=>validateTeamZone('Invalid/Zone'),{status:400});
});

test('reminder dates follow the configured project time zone',()=>{
  const stamp=Date.parse('2026-12-18T01:00:00Z');

  assert.equal(teamLocalTime('America/Toronto',stamp).date,'2026-12-17');
  assert.equal(teamLocalTime('Asia/Karachi',stamp).date,'2026-12-18');
});

test('board categories preserve completed and cancelled status',()=>{
  const stamp=Date.parse('2026-12-18T15:00:00Z');

  const base={
    timeZone:'America/Toronto',
    workDate:'2026-12-18',
    status:'scheduled'
  };

  assert.equal(teamTaskCategory(base,stamp),'today');

  assert.equal(
    teamTaskCategory({...base,workDate:'2026-12-19'},stamp),
    'scheduled'
  );

  assert.equal(
    teamTaskCategory({...base,workDate:'2026-12-17'},stamp),
    'overdue'
  );

  assert.equal(
    teamTaskCategory({...base,status:'in_progress'},stamp),
    'in_progress'
  );

  assert.equal(
    teamTaskCategory({...base,status:'completed'},stamp),
    'completed'
  );

  assert.equal(
    teamTaskCategory({...base,status:'cancelled'},stamp),
    'cancelled'
  );
});

test('shared board excludes private projects and sensitive fields',()=>{
  const data={
    projects:[
      {
        id:'allowed',
        title:'CRM',
        status:'active',
        memberIds:['member1'],
        description:'PRIVATE PROJECT DESCRIPTION',
        linkedBookingId:123
      },
      {
        id:'private',
        title:'PRIVATE PROJECT TITLE',
        status:'active',
        memberIds:['member2']
      }
    ],
    members:[
      {
        id:'member1',
        name:'Employee One',
        email:'work@example.test',
        phone:'PRIVATE PHONE',
        jobTitle:'Developer',
        shareEmail:false
      },
      {
        id:'member2',
        name:'PRIVATE EMPLOYEE',
        email:'private@example.test',
        shareEmail:true
      }
    ],
    tasks:[
      {
        id:'task1',
        projectId:'allowed',
        assigneeId:'member1',
        title:'Develop dashboard',
        instructions:'PRIVATE INSTRUCTIONS',
        status:'scheduled',
        workDate:'2026-12-18',
        timeZone:'UTC'
      },
      {
        id:'task2',
        projectId:'private',
        assigneeId:'member2',
        title:'PRIVATE TASK',
        status:'scheduled',
        workDate:'2026-12-18',
        timeZone:'UTC'
      }
    ]
  };

  const board=publicBoardProjection(data,{
    label:'Test board',
    project_ids:JSON.stringify(['allowed']),
    allow_email:true
  });

  assert.equal(board.projects.length,1);
  assert.equal(board.tasks.length,1);
  assert.equal(board.members.length,1);
  assert.equal(board.members[0].email,null);

  assert.ok(!JSON.stringify(board).includes('PRIVATE'));

  assert.equal(board.projects[0].linkedBookingId,undefined);
  assert.equal(board.tasks[0].instructions,undefined);
});

test('board emails require both sharing permission and member approval',()=>{
  const data={
    projects:[{
      id:'p1',
      title:'Office',
      status:'active',
      memberIds:['m1']
    }],
    members:[{
      id:'m1',
      name:'Employee',
      email:'employee@example.test',
      shareEmail:true
    }],
    tasks:[]
  };

  const share={
    label:'Office',
    project_ids:['p1'],
    allow_email:false
  };

  assert.equal(
    publicBoardProjection(data,share).members[0].email,
    null
  );

  assert.equal(
    publicBoardProjection(data,{
      ...share,
      allow_email:true
    }).members[0].email,
    'employee@example.test'
  );
});

test('non-team accounts cannot access internal employee endpoints',async()=>{
  const workspace=createTeamWorkspace({
    db:{
      execute(){
        throw Error('Unauthorized request reached database.');
      }
    }
  });

  for(const role of ['contractor','customer','admin']){
    await assert.rejects(
      workspace.memberWorkspace({role,id:'test'}),
      {status:403}
    );

    await assert.rejects(
      workspace.progress({role,id:'test'},'p1','t1','completed'),
      {status:403}
    );
  }
});

test('malformed board tokens are rejected before querying database',async()=>{
  const workspace=createTeamWorkspace({
    db:{
      execute(){
        throw Error('Malformed token reached database.');
      }
    }
  });

  await assert.rejects(
    workspace.sharedBoard('invalid-token'),
    {status:404}
  );
});
