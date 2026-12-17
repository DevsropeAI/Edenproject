import {randomUUID} from 'node:crypto';
import {
  dateOnly,
  elapsedMilliseconds,
  timeEntry
} from './time-clock.mjs';

const uuidPattern=
  /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

function fail(status,message){
  throw Object.assign(Error(message),{status});
}

function uuid(value){
  if(typeof value!=='string'||!uuidPattern.test(value)){
    fail(400,'Choose a valid identifier.');
  }

  return value;
}

export function teamClockProjectId(value){
  if(typeof value!=='string'||!value.startsWith('team-')){
    fail(400,'Choose an internal project.');
  }

  return uuid(value.slice(5));
}

export function teamClockEntry(row,stamp){
  return timeEntry({
    ...row,
    contractor_id:row.user_id,
    contractor_name:row.member_name,
    contractor_email:row.member_email,
    booking_id:'team-'+row.project_id
  },stamp);
}

export function createTeamTimeClock(
  db,
  {now=Date.now}={}
){
  async function ready(){
    const [versions]=await db.execute(`
      SELECT version FROM schema_migrations
      WHERE version='016_team_time_clock'
    `);

    if(versions.length!==1){
      fail(503,'Internal Time Clock requires database migration 016.');
    }
  }

  function worker(user){
    if(user?.role!=='team_member'||user.blocked){
      fail(403,'Team member access required.');
    }
  }

  async function transaction(fn){
    const c=await db.getConnection();

    try{
      await c.beginTransaction();

      const result=await fn(c);

      await c.commit();

      return result;
    }catch(error){
      await c.rollback();

      if(error.code==='ER_DUP_ENTRY'){
        fail(
          409,
          'You already have an open timer. Refresh Time Clock.'
        );
      }

      throw error;
    }finally{
      c.release();
    }
  }

  async function assignment(c,user,projectId,taskId){
    const [[project]]=await c.execute(`
      SELECT p.id,p.title,p.time_zone
      FROM team_projects p
      JOIN team_project_members pm
        ON pm.project_id=p.id
      JOIN users u
        ON u.id=pm.user_id
      WHERE p.id=? AND pm.user_id=?
        AND p.status='active'
        AND u.role='team_member'
        AND u.blocked=0
      FOR UPDATE
    `,[projectId,user.id]);

    if(!project){
      fail(403,'Choose an internal project assigned to you.');
    }

    let task=null;

    if(taskId){
      const [[record]]=await c.execute(`
        SELECT id,title,status
        FROM team_tasks
        WHERE id=? AND project_id=? AND assignee_id=?
        FOR UPDATE
      `,[uuid(taskId),projectId,user.id]);

      if(!record||
         !['scheduled','in_progress'].includes(record.status)){
        fail(409,'Choose an open task assigned to you.');
      }

      task=record;
    }

    return {project,task};
  }

  async function list(
    user,
    params=new URLSearchParams()
  ){
    if(user)worker(user);

    await ready();

    const clauses=[];
    const args=[];

    if(user){
      clauses.push('t.user_id=?');
      args.push(user.id);
    }else if(params.get('member')){
      clauses.push('t.user_id=?');
      args.push(params.get('member'));
    }

    if(params.get('from')){
      clauses.push('t.work_date>=?');
      args.push(dateOnly(params.get('from')));
    }

    if(params.get('to')){
      clauses.push('t.work_date<=?');
      args.push(dateOnly(params.get('to')));
    }

    const [rows]=await db.execute(`
      SELECT t.*,
        u.name AS member_name,
        u.email AS member_email
      FROM team_time_entries t
      LEFT JOIN users u ON u.id=t.user_id
      ${clauses.length?'WHERE '+clauses.join(' AND '):''}
      ORDER BY
        (t.status IN ('running','paused')) DESC,
        t.created_at_ms DESC
      LIMIT 1001
    `,args);

    const stamp=now();

    const [members]=user?[[]]:await db.execute(`
      SELECT u.id,u.name,u.email
      FROM team_members m
      JOIN users u ON u.id=m.user_id
      ORDER BY u.name
    `);

    return {
      serverNow:stamp,
      entries:rows.slice(0,1000)
        .map(row=>teamClockEntry(row,stamp)),
      contractors:members,
      hasMore:rows.length>1000
    };
  }

  async function mutate(user,body){
    worker(user);

    if(
      !body||
      typeof body!=='object'||
      !['start','pause','resume','stop'].includes(body.action)
    ){
      fail(400,'Choose a valid time-clock action.');
    }

    await ready();

    return transaction(async c=>{
      const stamp=now();

      if(body.action==='start'){
        if(typeof body.subject!=='string'||
           !body.subject.trim()||
           body.subject.length>150){
          fail(400,'Enter a valid subject.');
        }

        const projectId=teamClockProjectId(body.projectId);

        const taskId=body.taskId==null
          ?null
          :uuid(body.taskId);

        const {project,task}=await assignment(
          c,user,projectId,taskId
        );

        const [[open]]=await c.execute(`
          SELECT id FROM team_time_entries
          WHERE open_user_id=?
          FOR UPDATE
        `,[user.id]);

        if(open){
          fail(409,'Clock out of your current timer first.');
        }

        const zone=body.timeZone||project.time_zone;

        try{
          if(typeof zone!=='string'||zone.length>100){
            throw Error();
          }

          new Intl.DateTimeFormat('en',{
            timeZone:zone
          }).format();
        }catch{
          fail(400,'Choose a valid time zone.');
        }

        const parts=new Intl.DateTimeFormat('en-CA',{
          timeZone:zone,
          year:'numeric',
          month:'2-digit',
          day:'2-digit'
        }).formatToParts(new Date(stamp));

        const part=type=>parts.find(p=>p.type===type)?.value;

        const workDate=dateOnly(
          body.workDate||
          `${part('year')}-${part('month')}-${part('day')}`
        );

        const id=randomUUID();

        await c.execute(`
          INSERT INTO team_time_entries
          (
            id,user_id,project_id,task_id,subject,
            project_title,task_title,work_date,time_zone,
            status,elapsed_ms,started_at_ms,running_since_ms,
            created_at_ms,updated_at_ms
          )
          VALUES (?,?,?,?,?,?,?,?,?,'running',0,?,?,?,?)
        `,[
          id,user.id,projectId,task?.id??null,
          body.subject.trim(),project.title,task?.title??null,
          workDate,zone,stamp,stamp,stamp,stamp
        ]);

        return {
          id,
          status:'running',
          serverNow:stamp
        };
      }

      const id=uuid(body.id);

      const [[entry]]=await c.execute(`
        SELECT * FROM team_time_entries
        WHERE id=? AND user_id=?
        FOR UPDATE
      `,[id,user.id]);

      if(!entry){
        fail(404,'Timer unavailable.');
      }

      if(['submitted','approved'].includes(entry.status)){
        if(body.action==='stop'){
          return {
            id,
            status:entry.status,
            serverNow:stamp
          };
        }

        fail(409,'This time entry is already closed.');
      }

      if(body.action==='resume'){
        await assignment(
          c,user,entry.project_id,entry.task_id
        );

        if(entry.status==='running'){
          return {id,status:'running',serverNow:stamp};
        }
      }

      if(body.action==='pause'&&entry.status==='paused'){
        return {id,status:'paused',serverNow:stamp};
      }

      const status=
        body.action==='stop'?'submitted':
        body.action==='pause'?'paused':'running';

      await c.execute(`
        UPDATE team_time_entries
        SET status=?,
          elapsed_ms=?,
          running_since_ms=?,
          stopped_at_ms=?,
          updated_at_ms=?
        WHERE id=? AND user_id=?
      `,[
        status,
        elapsedMilliseconds(entry,stamp),
        status==='running'?stamp:null,
        status==='submitted'?stamp:null,
        stamp,
        id,
        user.id
      ]);

      return {
        id,
        status,
        serverNow:stamp
      };
    });
  }

  async function approve(id){
    await ready();

    const stamp=now();

    const [result]=await db.execute(`
      UPDATE team_time_entries
      SET status='approved',
        approved_at_ms=?,
        updated_at_ms=?
      WHERE id=? AND status='submitted'
    `,[stamp,stamp,uuid(id)]);

    if(!result.affectedRows){
      fail(409,'Only submitted time entries can be approved.');
    }

    return {approved:true};
  }

  return {list,mutate,approve};
}