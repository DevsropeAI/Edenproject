import test from 'node:test';
import assert from 'node:assert/strict';

import {
  permanentBoardId,
  publicBoardProjection,
  createTeamWorkspace
} from './team-workspace.mjs';

const stamp=Date.parse('2026-12-17T12:00:00Z');

function sampleData(){
  return {
    projects:[
      {
        id:'p1',
        title:'CRM Development',
        status:'active',
        memberIds:['m1'],
        description:'PRIVATE DESCRIPTION',
        linkedBookingId:1
      },
      {
        id:'p2',
        title:'New future project',
        status:'active',
        memberIds:['m2']
      },
      {
        id:'p3',
        title:'Archived project',
        status:'archived',
        memberIds:['m3']
      }
    ],
    members:[
      {
        id:'m1',
        name:'Developer',
        email:'developer@example.test',
        shareEmail:true,
        phone:'PRIVATE PHONE'
      },
      {
        id:'m2',
        name:'QA',
        email:'qa@example.test',
        shareEmail:false
      },
      {
        id:'m3',
        name:'Archived employee',
        shareEmail:false
      }
    ],
    tasks:[
      {
        id:'t1',
        projectId:'p1',
        assigneeId:'m1',
        title:'Build CRM dashboard',
        status:'in_progress',
        workDate:'2026-12-17',
        timeZone:'UTC',
        instructions:'PRIVATE INSTRUCTIONS'
      },
      {
        id:'t2',
        projectId:'p2',
        assigneeId:'m2',
        title:'Test login',
        status:'scheduled',
        workDate:'2026-12-18',
        timeZone:'UTC'
      },
      {
        id:'t3',
        projectId:'p3',
        assigneeId:'m3',
        title:'Archived task',
        status:'scheduled',
        workDate:'2026-12-18',
        timeZone:'UTC'
      },
      {
        id:'t4',
        projectId:'p1',
        assigneeId:null,
        title:'Prepare documentation',
        status:'scheduled',
        workDate:'2026-12-19',
        timeZone:'UTC'
      }
    ]
  };
}

test('permanent board includes all current active internal projects when authorized',()=>{
  const board=publicBoardProjection(
    sampleData(),
    {
      id:permanentBoardId,
      label:'Project Management',
      project_ids:['*'],
      allow_email:true
    },
    stamp
  );

  assert.deepEqual(
    board.projects.map(project=>project.id),
    ['p1','p2']
  );

  assert.deepEqual(
    board.tasks.map(task=>task.id),
    ['t1','t2','t4']
  );

  assert.equal(board.members.length,2);
  assert.equal(board.members[0].email,'developer@example.test');
  assert.equal(board.members[1].email,null);
  assert.equal(board.tasks[2].assigneeId,null);

  assert.ok(!JSON.stringify(board).includes('PRIVATE'));

  assert.equal(board.projects[0].linkedBookingId,undefined);
  assert.equal(board.tasks[0].instructions,undefined);
});

test('permanent board supports explicit selected projects',()=>{
  const board=publicBoardProjection(
    sampleData(),
    {
      id:permanentBoardId,
      label:'Selected projects',
      project_ids:['p1'],
      allow_email:false
    },
    stamp
  );

  assert.deepEqual(
    board.projects.map(project=>project.id),
    ['p1']
  );

  assert.ok(
    board.tasks.every(task=>task.projectId==='p1')
  );

  assert.equal(board.members[0].email,null);
});

test('ordinary share tokens cannot use the permanent board wildcard',()=>{
  const board=publicBoardProjection(
    sampleData(),
    {
      id:'normal-share',
      label:'Limited share',
      project_ids:['*'],
      allow_email:true
    },
    stamp
  );

  assert.equal(board.projects.length,0);
  assert.equal(board.tasks.length,0);
  assert.equal(board.members.length,0);
});

test('unpublished permanent board fails before loading project records',async()=>{
  let queries=0;

  const workspace=createTeamWorkspace({
    db:{
      async execute(sql,args){
        queries++;

        assert.match(sql,/FROM team_board_shares/);
        assert.match(sql,/revoked_at_ms IS NULL/);
        assert.equal(args[0],permanentBoardId);

        return [[]];
      }
    }
  });

  await assert.rejects(
    workspace.permanentBoard(),
    {status:404}
  );

  assert.equal(queries,1);
});

test('publishing requires explicit confirmation',async()=>{
  const workspace=createTeamWorkspace({
    db:{
      getConnection(){
        assert.fail('Unconfirmed publication reached database.');
      }
    }
  });

  await assert.rejects(
    workspace.admin({
      action:'configurePermanentBoard',
      enabled:true,
      allProjects:true
    }),
    {status:400}
  );
});

test('unpublishing does not delete existing project or task data',async()=>{
  const calls=[];

  const workspace=createTeamWorkspace({
    db:{
      async execute(sql,args){
        calls.push({sql,args});

        return [{affectedRows:1}];
      }
    }
  });

  const result=await workspace.admin({
    action:'configurePermanentBoard',
    enabled:false
  });

  assert.equal(result.enabled,false);
  assert.equal(calls.length,1);

  assert.match(
    calls[0].sql,
    /UPDATE team_board_shares/
  );

  assert.equal(calls[0].args[1],permanentBoardId);

  assert.ok(
    !/\b(?:DELETE|DROP|TRUNCATE)\b/i.test(calls[0].sql)
  );
});