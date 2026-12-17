import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {createTeamTimeClock} from './team-time-clock.mjs';

const statuses=new Set([
  'scheduled','in_progress','completed','cancelled'
]);

const activeStatuses=new Set(['scheduled','in_progress']);

export const permanentBoardId=
  '00000000-0000-4000-8000-000000000015';

const permanentBoardExpiry=253402300799999;

const uuidPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

const memberPattern=/^[a-f0-9]{64}$/;

const emailPattern=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function fail(status,message){
  throw Object.assign(Error(message),{status});
}

function clean(value,max,label,required=true){
  if(typeof value!=='string')fail(400,'Enter '+label+'.');

  const result=value.trim();

  if((required&&!result)||result.length>max){
    fail(400,'Enter a valid '+label+'.');
  }

  return result;
}

function uuid(value){
  if(typeof value!=='string'||!uuidPattern.test(value)){
    fail(400,'Invalid project or task identifier.');
  }

  return value;
}

function memberId(value){
  if(typeof value!=='string'||!memberPattern.test(value)){
    fail(400,'Invalid team member.');
  }

  return value;
}

function iso(value){
  return value==null?null:new Date(Number(value)).toISOString();
}

function parse(value){
  return typeof value==='string'?JSON.parse(value):value;
}

function hash(value){
  return createHash('sha256').update(value).digest('hex');
}

export function validateTeamDate(value){
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)){
    fail(400,'Choose a valid assigned date.');
  }

  const date=new Date(value+'T00:00:00Z');

  if(!Number.isFinite(date.getTime())||
     date.toISOString().slice(0,10)!==value||
     value<'1000-01-01'){
    fail(400,'Choose a valid assigned date.');
  }

  return value;
}

export function validateTeamZone(value){
  const zone=clean(value,100,'time zone');

  try{
    new Intl.DateTimeFormat('en',{timeZone:zone}).format();
  }catch{
    fail(400,'Choose a valid time zone.');
  }

  return zone;
}

export function teamLocalTime(timeZone,stamp=Date.now()){
  const parts=new Intl.DateTimeFormat('en-CA',{
    timeZone,
    year:'numeric',
    month:'2-digit',
    day:'2-digit',
    hour:'2-digit',
    hourCycle:'h23'
  }).formatToParts(new Date(stamp));

  const part=type=>parts.find(p=>p.type===type)?.value;

  return {
    date:`${part('year')}-${part('month')}-${part('day')}`,
    hour:Number(part('hour'))
  };
}

export function teamOverdueDays(task,stamp=Date.now()){
  if(task.status==='completed'||task.status==='cancelled')return 0;

  const today=teamLocalTime(task.timeZone||'UTC',stamp).date;
  const deadline=task.dueDate||task.workDate;

  const elapsed=(
    Date.parse(today+'T00:00:00Z')-
    Date.parse(deadline+'T00:00:00Z')
  )/86400000;

  return Number.isFinite(elapsed)
    ?Math.max(0,Math.round(elapsed))
    :0;
}

export function teamTaskCategory(task,stamp=Date.now()){
  if(task.status==='completed')return 'completed';
  if(task.status==='cancelled')return 'cancelled';

  const today=teamLocalTime(task.timeZone,stamp).date;

  if((task.dueDate||task.workDate)<today)return 'overdue';
  if(task.status==='in_progress')return 'in_progress';
  if(task.workDate<=today)return 'today';

  return 'scheduled';
}

function publicTask(row){
  return {
    id:row.id,
    projectId:row.project_id,
    assigneeId:row.assignee_id,
    title:row.title,
    instructions:row.instructions,
    phase:row.phase,
    workDate:row.workDate,
    dueDate:row.dueDate||row.workDate,
    projectToday:teamLocalTime(row.time_zone||'UTC').date,
    status:row.status,
    version:Number(row.version),
    assignmentVersion:Number(row.assignment_version),
    timeZone:row.time_zone,
    createdAt:iso(row.created_at_ms),
    updatedAt:iso(row.updated_at_ms),
    completedAt:iso(row.completed_at_ms),
    startsAt:null,
    endsAt:null
  };
}

const taskSelect=`
  SELECT t.*,DATE_FORMAT(t.work_date,'%Y-%m-%d') AS workDate,
    DATE_FORMAT(t.due_date,'%Y-%m-%d') AS dueDate,
    p.time_zone,p.title AS project_title,p.status AS project_status
  FROM team_tasks t JOIN team_projects p ON p.id=t.project_id
`;

export function publicBoardProjection(data,share,stamp=Date.now()){
  const allowed=new Set(parse(share.project_ids)||[]);

  const allProjects=
    share.id===permanentBoardId&&allowed.has('*');

  const projects=data.projects.filter(
    p=>(allProjects||allowed.has(p.id))&&p.status==='active'
  );

  const projectIds=new Set(projects.map(p=>p.id));

  const tasks=data.tasks.filter(
    t=>projectIds.has(t.projectId)&&t.status!=='cancelled'
  );

  const visibleMembers=new Set([
    ...projects.flatMap(p=>p.memberIds),
    ...tasks.map(t=>t.assigneeId).filter(Boolean)
  ]);

  const members=data.members.filter(m=>visibleMembers.has(m.id));

  return {
    label:share.label,
    generatedAt:new Date(stamp).toISOString(),
    projects:projects.map(p=>({
      id:p.id,
      title:p.title
    })),
    members:members.map(m=>({
      id:m.id,
      name:m.name,
      jobTitle:m.jobTitle,
      department:m.department,
      active:!m.blocked,
      email:share.allow_email&&m.shareEmail?m.email:null
    })),
    tasks:tasks.map(t=>({
      id:t.id,
      projectId:t.projectId,
      assigneeId:t.assigneeId,
      title:t.title,
      workDate:t.workDate,
      dueDate:t.dueDate||t.workDate,
      overdueDays:teamOverdueDays(t,stamp),
      dueToday:activeStatuses.has(t.status)&&
        (t.dueDate||t.workDate)===teamLocalTime(t.timeZone||'UTC',stamp).date,
      status:t.status,
      category:teamTaskCategory(t,stamp),
      createdAt:t.createdAt,
      completedAt:t.completedAt
    }))
  };
}

export function createTeamWorkspace({
  db,
  transport,
  from,
  appUrl='',
  now:clock=Date.now
}){
  const rows=async(sql,args=[])=>(await db.execute(sql,args))[0];

  const timeClock=createTeamTimeClock(db);

  async function transaction(fn){
    const c=await db.getConnection();

    try{
      await c.beginTransaction();

      const result=await fn(c);

      await c.commit();

      return result;
    }catch(error){
      await c.rollback();
      throw error;
    }finally{
      c.release();
    }
  }

  function worker(user){
    if(user?.role!=='team_member'||user.blocked){
      fail(403,'Team member access required.');
    }
  }

  async function validateMembers(c,ids){
    if(!Array.isArray(ids)||ids.length>200){
      fail(400,'Choose valid team members.');
    }

    const unique=[...new Set(ids.map(memberId))].sort();

    for(const id of unique){
      const [[member]]=await c.execute(`
        SELECT m.user_id
        FROM team_members m JOIN users u ON u.id=m.user_id
        WHERE m.user_id=? AND u.role='team_member' AND u.blocked=0
        FOR UPDATE
      `,[id]);

      if(!member)fail(400,'A selected team member is unavailable.');
    }

    return unique;
  }

  async function projectLock(c,id){
    const [[project]]=await c.execute(
      'SELECT * FROM team_projects WHERE id=? FOR UPDATE',
      [uuid(id)]
    );

    if(!project)fail(404,'Project not found.');

    return project;
  }

  async function checkMembership(c,projectId,userId){
    if(!userId)return;

    const [[member]]=await c.execute(`
      SELECT pm.user_id
      FROM team_project_members pm JOIN users u ON u.id=pm.user_id
      WHERE pm.project_id=? AND pm.user_id=?
      AND u.blocked=0 AND u.role='team_member'
      FOR UPDATE
    `,[projectId,userId]);

    if(!member){
      fail(400,'Choose an active member of this project.');
    }
  }

  async function queueMail(c,task,type,keySuffix='',stamp=Date.now()){
    if(!task.assignee_id)return;

    const eventKey=[
      task.id,
      task.assignment_version,
      type,
      keySuffix
    ].join(':');

    await c.execute(`
      INSERT IGNORE INTO team_task_mail
        (id,event_key,task_id,recipient_id,assignment_version,
        event_type,delivery_status,next_attempt_at_ms,created_at_ms)
      VALUES (?,?,?,?,?,?,'pending',?,?)
    `,[
      randomUUID(),eventKey,task.id,task.assignee_id,
      task.assignment_version,type,stamp,stamp
    ]);
  }

  async function createMember(body,hashPassword){
    const name=clean(body.name,100,'name');

    const email=clean(body.email,254,'email').toLowerCase();

    const password=body.password;

    if(!emailPattern.test(email)||
       /[\r\n]/.test(email)||
       typeof password!=='string'||
       password.length<8||
       password.length>256){
      fail(400,'Enter a valid email and password of at least 8 characters.');
    }

    const phone=clean(body.phone??'',35,'phone',false);

    const jobTitle=clean(body.jobTitle,100,'job title');

    const department=clean(body.department??'',100,'department',false);

    const id=randomBytes(32).toString('hex');

    const passwordHash=hashPassword(password);

    try{
      return await transaction(async c=>{
        await c.execute(`
          INSERT INTO users
            (id,email,password,name,phone,role,customer,contractor,area,service)
          VALUES (?,?,?,?,?,'team_member',0,0,'','')
        `,[id,email,passwordHash,name,phone]);

        await c.execute(`
          INSERT INTO team_members
            (user_id,job_title,department,share_email,created_at_ms)
          VALUES (?,?,?,?,?)
        `,[id,jobTitle,department,body.shareEmail===true,Date.now()]);

        return {id,created:true};
      });
    }catch(error){
      if(error.code==='ER_DUP_ENTRY'){
        fail(409,'An account already uses this email.');
      }

      throw error;
    }
  }

  async function updateMember(body){
    const id=memberId(body.id);

    const name=clean(body.name,100,'name');

    const title=clean(body.jobTitle,100,'job title');

    const department=clean(body.department??'',100,'department',false);

    const phone=clean(body.phone??'',35,'phone',false);

    if(typeof body.blocked!=='boolean')fail(400,'Choose account status.');

    return transaction(async c=>{
      const [[member]]=await c.execute(`
        SELECT u.id FROM users u
        JOIN team_members m ON m.user_id=u.id
        WHERE u.id=? AND u.role='team_member'
        FOR UPDATE
      `,[id]);

      if(!member)fail(404,'Team member not found.');

      await c.execute(`
        UPDATE users SET name=?,phone=?,blocked=?
        WHERE id=? AND role='team_member'
      `,[name,phone,body.blocked,id]);

      await c.execute(`
        UPDATE team_members
        SET job_title=?,department=?,share_email=?
        WHERE user_id=?
      `,[title,department,body.shareEmail===true,id]);

      if(body.blocked){
        await c.execute('DELETE FROM sessions WHERE user_id=?',[id]);
      }

      return {id,updated:true};
    });
  }

  async function saveProject(body){
    const editing=body.id!=null;

    const id=editing?uuid(body.id):randomUUID();

    const title=clean(body.title,200,'project name');

    const description=clean(body.description??'',10000,'description',false);

    const timeZone=validateTeamZone(body.timeZone);

    const linkedBookingId=body.linkedBookingId==null||body.linkedBookingId===''
      ?null:Number(body.linkedBookingId);

    if(linkedBookingId!==null&&
       (!Number.isSafeInteger(linkedBookingId)||linkedBookingId<1)){
      fail(400,'Choose a valid linked lead.');
    }

    return transaction(async c=>{
      const old=editing?await projectLock(c,id):null;

      if(old&&Number(body.version)!==Number(old.version)){
        fail(409,'Project changed. Refresh and try again.');
      }

      if(linkedBookingId!==null){
        const [[lead]]=await c.execute(`
          SELECT id FROM bookings
          WHERE id=? AND COALESCE(
            JSON_UNQUOTE(JSON_EXTRACT(details,'$.customerDeleted')),
            'false'
          )<>'true'
        `,[linkedBookingId]);

        if(!lead)fail(400,'The linked lead is unavailable.');
      }

      const members=await validateMembers(c,body.memberIds??[]);

      if(old){
        const [assigned]=await c.execute(`
          SELECT DISTINCT assignee_id
          FROM team_tasks
          WHERE project_id=? AND assignee_id IS NOT NULL
        `,[id]);

        if(assigned.some(t=>!members.includes(t.assignee_id))){
          fail(409,'Reassign existing tasks before removing their team member.');
        }
      }

      const now=Date.now();

      if(old){
        await c.execute(`
          UPDATE team_projects
          SET title=?,description=?,linked_booking_id=?,time_zone=?,
            updated_at_ms=?,version=version+1
          WHERE id=?
        `,[title,description,linkedBookingId,timeZone,now,id]);
      }else{
        await c.execute(`
          INSERT INTO team_projects
            (id,title,description,linked_booking_id,time_zone,
            created_at_ms,updated_at_ms)
          VALUES (?,?,?,?,?,?,?)
        `,[id,title,description,linkedBookingId,timeZone,now,now]);
      }

      await c.execute(
        'DELETE FROM team_project_members WHERE project_id=?',
        [id]
      );

      for(const member of members){
        await c.execute(`
          INSERT INTO team_project_members (project_id,user_id)
          VALUES (?,?)
        `,[id,member]);
      }

      return {
        id,
        version:old?Number(old.version)+1:1
      };
    });
  }

  async function saveTask(body){
    const projectId=uuid(body.projectId);

    const editing=body.id!=null;

    const id=editing?uuid(body.id):randomUUID();

    const assignee=body.assigneeId?memberId(body.assigneeId):null;

    const title=clean(body.title,200,'task title');

    const instructions=clean(body.instructions??'',10000,'instructions',false);

    const phase=clean(body.phase??'',100,'phase',false);

    const workDate=validateTeamDate(body.workDate);

    const status=body.status??'scheduled';

    if(!statuses.has(status))fail(400,'Choose a valid task status.');

    return transaction(async c=>{
      const project=await projectLock(c,projectId);

      if(project.status!=='active')fail(409,'Project is not active.');

      const [[old]]=editing?await c.execute(`
        SELECT *,DATE_FORMAT(work_date,'%Y-%m-%d') AS workDate,
          DATE_FORMAT(due_date,'%Y-%m-%d') AS dueDate
        FROM team_tasks WHERE id=? AND project_id=? FOR UPDATE
      `,[id,projectId]):[[]];

      if(editing&&!old)fail(404,'Task not found.');

      if(old&&Number(body.version)!==Number(old.version)){
        fail(409,'Task changed. Refresh and try again.');
      }

      const dueDate=validateTeamDate(
        body.dueDate??old?.dueDate??workDate
      );

      if(dueDate<workDate){
        fail(400,'Due date cannot be before assigned date.');
      }

      // Membership changes require explicit administrator confirmation.
      // Membership and task assignment use the same transaction.
      if(assignee&&body.addProjectMember===true){
        await validateMembers(c,[assignee]);

        const [membership]=await c.execute(
          'INSERT IGNORE INTO team_project_members (project_id,user_id) VALUES (?,?)',
          [projectId,assignee]
        );

        if(membership.affectedRows){
          await c.execute(
            'UPDATE team_projects SET version=version+1,updated_at_ms=? WHERE id=?',
            [Date.now(),projectId]
          );
        }
      }

      await checkMembership(c,projectId,assignee);

      const now=Date.now();

      const assignmentChanged=!old||
        old.assignee_id!==assignee||
        old.workDate!==workDate||
        (old.dueDate||old.workDate)!==dueDate||
        old.title!==title||
        old.instructions!==instructions||
        (!activeStatuses.has(old.status)&&activeStatuses.has(status));

      const assignmentVersion=old
        ?Number(old.assignment_version)+(assignmentChanged?1:0)
        :1;

      const completedAt=status==='completed'
        ?old?.completed_at_ms??now
        :null;

      if(old){
        await c.execute(`
          UPDATE team_tasks
          SET assignee_id=?,title=?,instructions=?,phase=?,work_date=?,due_date=?,
            status=?,version=version+1,assignment_version=?,
            updated_at_ms=?,completed_at_ms=?
          WHERE id=? AND project_id=?
        `,[
          assignee,title,instructions,phase,workDate,dueDate,status,
          assignmentVersion,now,completedAt,id,projectId
        ]);
      }else{
        await c.execute(`
          INSERT INTO team_tasks
            (id,project_id,assignee_id,title,instructions,phase,
            work_date,due_date,status,created_at_ms,updated_at_ms,completed_at_ms)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
        `,[
          id,projectId,assignee,title,instructions,phase,
          workDate,dueDate,status,now,now,completedAt
        ]);
      }

      if(assignmentChanged&&assignee&&activeStatuses.has(status)){
        await queueMail(c,{
          id,
          assignee_id:assignee,
          assignment_version:assignmentVersion
        },!old||old.assignee_id!==assignee?'assigned':'updated');
      }

      return {
        id,
        version:old?Number(old.version)+1:1
      };
    });
  }

  async function progress(user,projectId,taskId,target){
    worker(user);

    if(!['in_progress','completed'].includes(target)){
      fail(400,'Unsupported task action.');
    }

    return transaction(async c=>{
      const project=await projectLock(c,projectId);

      if(project.status!=='active')fail(404,'Task unavailable.');

      const [[task]]=await c.execute(`
        SELECT t.* FROM team_tasks t
        JOIN team_project_members pm
          ON pm.project_id=t.project_id AND pm.user_id=t.assignee_id
        WHERE t.id=? AND t.project_id=? AND t.assignee_id=?
        FOR UPDATE
      `,[uuid(taskId),projectId,user.id]);

      if(!task)fail(404,'Task unavailable.');

      if(task.status==='cancelled'){
        fail(409,'This task was cancelled.');
      }

      if(task.status==='completed'&&target!=='completed'){
        fail(409,'Completed tasks cannot be reopened by employees.');
      }

      if(task.status!==target){
        const now=Date.now();

        await c.execute(`
          UPDATE team_tasks
          SET status=?,updated_at_ms=?,completed_at_ms=?,version=version+1
          WHERE id=? AND assignee_id=?
        `,[target,now,target==='completed'?now:null,task.id,user.id]);

        task.status=target;
        task.completed_at_ms=target==='completed'?now:null;
      }

      return {
        status:task.status,
        completedAt:iso(task.completed_at_ms)
      };
    });
  }

  async function snapshot(){
    const [members,projects,assignments,tasks,shares,mailHistory]=await Promise.all([
      rows(`
        SELECT u.id,u.name,u.email,u.phone,u.blocked,
          m.job_title,m.department,m.share_email
        FROM team_members m JOIN users u ON u.id=m.user_id
        ORDER BY u.name
      `),
      rows('SELECT * FROM team_projects ORDER BY updated_at_ms DESC'),
      rows('SELECT project_id,user_id FROM team_project_members'),
      rows(taskSelect+' ORDER BY t.work_date,t.created_at_ms'),
      rows(`
        SELECT id,label,project_ids,allow_email,
          created_at_ms,expires_at_ms,revoked_at_ms
        FROM team_board_shares ORDER BY created_at_ms DESC
      `),
      rows(`
        SELECT m.task_id,m.recipient_id,m.event_type,
          m.delivery_status,m.attempts,m.created_at_ms,
          m.sent_at_ms,m.next_attempt_at_ms
        FROM team_task_mail m
        JOIN team_tasks t ON t.id=m.task_id
          AND t.assignment_version=m.assignment_version
          AND t.assignee_id=m.recipient_id
        ORDER BY m.created_at_ms DESC,m.id DESC
      `)
    ]);

    const latestMail=new Map();

    for(const item of mailHistory){
      if(!latestMail.has(item.task_id)){
        latestMail.set(item.task_id,item);
      }
    }

    return {
      members:members.map(m=>({
        id:m.id,name:m.name,email:m.email,phone:m.phone,
        blocked:Boolean(m.blocked),jobTitle:m.job_title,
        department:m.department,shareEmail:Boolean(m.share_email)
      })),
      projects:projects.map(p=>({
        id:p.id,title:p.title,description:p.description,
        linkedBookingId:p.linked_booking_id,
        timeZone:p.time_zone,status:p.status,
        version:Number(p.version),
        createdAt:iso(p.created_at_ms),
        memberIds:assignments
          .filter(a=>a.project_id===p.id)
          .map(a=>a.user_id)
      })),
      tasks:tasks.map(row=>{
        const mail=latestMail.get(row.id);

        return {
          ...publicTask(row),
          mailDelivery:mail?{
            type:mail.event_type,
            status:mail.delivery_status,
            attempts:Number(mail.attempts),
            queuedAt:iso(mail.created_at_ms),
            sentAt:iso(mail.sent_at_ms),
            nextAttemptAt:iso(mail.next_attempt_at_ms)
          }:null
        };
      }),
      shares:shares.map(s=>({
        id:s.id,label:s.label,projectIds:parse(s.project_ids),
        allowEmail:Boolean(s.allow_email),
        createdAt:iso(s.created_at_ms),
        expiresAt:iso(s.expires_at_ms),
        revokedAt:iso(s.revoked_at_ms)
      }))
    };
  }

  async function memberWorkspace(user){
    worker(user);

    const [member]=await rows(`
      SELECT job_title,department FROM team_members WHERE user_id=?
    `,[user.id]);

    if(!member)fail(403,'Team member profile is unavailable.');

    const projects=await rows(`
      SELECT p.* FROM team_projects p
      JOIN team_project_members pm ON pm.project_id=p.id
      WHERE pm.user_id=? AND p.status='active'
      ORDER BY p.updated_at_ms DESC
    `,[user.id]);

    const tasks=await rows(taskSelect+`
      WHERE t.assignee_id=? AND p.status='active'
      ORDER BY t.work_date,t.created_at_ms
    `,[user.id]);

    return {
      account:{
        id:user.id,email:user.email,name:user.name,
        role:'team_member',
        jobTitle:member.job_title,
        department:member.department
      },
      records:projects.map(p=>({
        id:'team-'+p.id,
        kind:'internal',
        stage:'project',
        title:p.title,
        customerName:'Internal team',
        workflowStatus:'Active',
        assignmentNote:p.description,
        request:{
          serviceTitle:p.title,
          notes:p.description
        },
        quotation:null,
        tasks:tasks.filter(t=>t.project_id===p.id).map(publicTask)
      }))
    };
  }

  async function configurePermanentBoard(body){
    if(typeof body.enabled!=='boolean'){
      fail(400,'Choose the board publication status.');
    }

    if(!body.enabled){
      await rows(`
        UPDATE team_board_shares
        SET revoked_at_ms=?
        WHERE id=? AND revoked_at_ms IS NULL
      `,[Date.now(),permanentBoardId]);

      return {enabled:false};
    }

    if(body.confirmPublic!==true){
      fail(400,'Confirm that anyone can view the published board.');
    }

    const label=clean(
      body.label||'Project Management',
      150,
      'board name'
    );

    const allProjects=body.allProjects===true;

    let ids=['*'];

    if(!allProjects){
      if(!Array.isArray(body.projectIds)||
         !body.projectIds.length||
         body.projectIds.length>200){
        fail(400,'Select projects to publish.');
      }

      ids=[...new Set(body.projectIds.map(uuid))].sort();
    }

    return transaction(async c=>{
      if(!allProjects){
        for(const id of ids){
          const project=await projectLock(c,id);

          if(project.status!=='active'){
            fail(400,'Choose active projects only.');
          }
        }
      }

      await c.execute(`
        INSERT INTO team_board_shares
          (
            id,label,token_hash,project_ids,
            allow_email,created_at_ms,
            expires_at_ms,revoked_at_ms
          )
        VALUES (?,?,?,?,?,?,?,NULL)
        ON DUPLICATE KEY UPDATE
          label=VALUES(label),
          project_ids=VALUES(project_ids),
          allow_email=VALUES(allow_email),
          expires_at_ms=VALUES(expires_at_ms),
          revoked_at_ms=NULL
      `,[
        permanentBoardId,
        label,
        hash('quality-copilot-permanent-project-board'),
        JSON.stringify(ids),
        body.allowEmail===true,
        Date.now(),
        permanentBoardExpiry
      ]);

      return {
        enabled:true,
        allProjects,
        path:'/project-management'
      };
    });
  }

  async function permanentBoard(){
    const [share]=await rows(`
      SELECT *
      FROM team_board_shares
      WHERE id=?
        AND revoked_at_ms IS NULL
        AND expires_at_ms>?
    `,[permanentBoardId,Date.now()]);

    if(!share){
      fail(404,'Project management board is not published.');
    }

    const data=await snapshot();

    return publicBoardProjection(data,share);
  }

  async function createShare(body){
    const label=clean(body.label,150,'board name');

    if(!Array.isArray(body.projectIds)||
       body.projectIds.length<1||
       body.projectIds.length>200){
      fail(400,'Select at least one project to share.');
    }

    const ids=[...new Set(body.projectIds.map(uuid))];

    const days=Number(body.expiresInDays??30);

    if(!Number.isInteger(days)||days<1||days>365){
      fail(400,'Choose an expiry between 1 and 365 days.');
    }

    const token=randomBytes(32).toString('hex');

    const id=randomUUID();

    const now=Date.now();

    return transaction(async c=>{
      for(const projectId of ids.sort()){
        const p=await projectLock(c,projectId);

        if(p.status!=='active')fail(400,'Choose active projects only.');
      }

      await c.execute(`
        INSERT INTO team_board_shares
          (id,label,token_hash,project_ids,allow_email,
          created_at_ms,expires_at_ms)
        VALUES (?,?,?,?,?,?,?)
      `,[
        id,label,hash(token),JSON.stringify(ids),
        body.allowEmail===true,now,now+days*86400000
      ]);

      return {id,token,expiresAt:iso(now+days*86400000)};
    });
  }

  async function revokeShare(body){
    await rows(`
      UPDATE team_board_shares
      SET revoked_at_ms=?
      WHERE id=? AND revoked_at_ms IS NULL
    `,[Date.now(),uuid(body.id)]);

    return {revoked:true};
  }

  async function sharedBoard(token){
    if(typeof token!=='string'||!memberPattern.test(token)){
      fail(404,'Board unavailable.');
    }

    const [share]=await rows(`
      SELECT * FROM team_board_shares
      WHERE token_hash=?
        AND revoked_at_ms IS NULL
        AND expires_at_ms>?
        AND id<>?
    `,[hash(token),Date.now(),permanentBoardId]);

    if(!share)fail(404,'Board unavailable.');

    const data=await snapshot();

    return publicBoardProjection(data,share);
  }

  async function manualReminder(body){
    return transaction(async c=>{
      const project=await projectLock(c,body.projectId);

      if(project.status!=='active')fail(409,'Project is not active.');

      const [[task]]=await c.execute(`
        SELECT * FROM team_tasks WHERE id=? AND project_id=? FOR UPDATE
      `,[uuid(body.id),project.id]);

      if(!task||!task.assignee_id||!activeStatuses.has(task.status)){
        fail(409,'Choose an active assigned task.');
      }

      const slot=Math.floor(Date.now()/300000);

      await queueMail(c,task,'manual',String(slot));

      return {queued:true};
    });
  }

  async function memberNotifications(user,body){
    worker(user);

    if(body!==undefined){
      if(!Array.isArray(body.ids)||body.ids.length>100){
        fail(400,'Choose valid notifications.');
      }

      for(const id of body.ids){
        await rows(`
          UPDATE team_task_mail SET read_at_ms=?
          WHERE id=? AND recipient_id=? AND read_at_ms IS NULL
        `,[Date.now(),uuid(id),user.id]);
      }
    }

    const data=await rows(`
      SELECT m.id,m.event_type,m.created_at_ms,m.read_at_ms,
        t.title,t.project_id,t.assignee_id,p.title AS project_title
      FROM team_task_mail m
      JOIN team_tasks t ON t.id=m.task_id
      JOIN team_projects p ON p.id=t.project_id
      JOIN team_project_members pm
        ON pm.project_id=p.id AND pm.user_id=m.recipient_id
      WHERE m.recipient_id=? AND t.assignee_id=?
        AND p.status='active'
      ORDER BY m.created_at_ms DESC LIMIT 200
    `,[user.id,user.id]);

    const items=data.map(n=>({
      id:n.id,
      bookingId:'team-'+n.project_id,
      path:'/contractor-work/team-'+n.project_id,
      category:'tasks',
      title:n.event_type==='assigned'?'New task assigned':
        n.event_type==='updated'?'Task assignment updated':'Task reminder',
      message:n.project_title+' · '+n.title,
      createdAt:iso(n.created_at_ms),
      readAt:iso(n.read_at_ms)
    }));

    return {
      items,
      unread:items.filter(n=>!n.readAt).length
    };
  }

  async function admin(body,hashPassword){
    switch(body.action){
      case 'createMember':return createMember(body,hashPassword);
      case 'updateMember':return updateMember(body);
      case 'saveProject':return saveProject(body);
      case 'saveTask':return saveTask(body);
      case 'createShare':return createShare(body);
      case 'configurePermanentBoard':
        return configurePermanentBoard(body);
      case 'revokeShare':return revokeShare(body);
      case 'remindTask':return manualReminder(body);
      default:fail(400,'Unsupported team workspace action.');
    }
  }

  async function mailTick(){
    if(!transport||!from)return;

    const c=await db.getConnection();

    let locked=false;

    try{
      const [[lock]]=await c.query(`
        SELECT GET_LOCK(CONCAT(DATABASE(),':team-mail'),0) AS acquired
      `);

      if(Number(lock.acquired)!==1)return;

      locked=true;

      const now=clock();

      const [due]=await c.execute(taskSelect+`
        JOIN users u ON u.id=t.assignee_id
        WHERE t.status IN ('scheduled','in_progress')
          AND p.status='active' AND u.blocked=0
          AND u.role='team_member'
          AND COALESCE(t.due_date,t.work_date)<=DATE_ADD(UTC_DATE(),INTERVAL 1 DAY)
      `);

      for(const task of due){
        const local=teamLocalTime(task.time_zone,now);

        const deadline=task.dueDate||task.workDate;

        if(local.hour<9||deadline>local.date)continue;

        await queueMail(
          c,task,
          deadline<local.date?'overdue':'due',
          local.date,now
        );
      }

      const [jobs]=await c.execute(`
        SELECT m.*,t.title,t.instructions,t.status,t.assignee_id,
          t.assignment_version AS current_assignment_version,
          DATE_FORMAT(t.work_date,'%Y-%m-%d') AS workDate,
          DATE_FORMAT(t.due_date,'%Y-%m-%d') AS dueDate,
          p.title AS project_title,p.status AS project_status,
          u.name,u.email,u.blocked,u.role
        FROM team_task_mail m
        JOIN team_tasks t ON t.id=m.task_id
        JOIN team_projects p ON p.id=t.project_id
        JOIN users u ON u.id=m.recipient_id
        WHERE m.delivery_status IN ('pending','retry')
          AND m.next_attempt_at_ms<=?
        ORDER BY m.created_at_ms LIMIT 30
      `,[now]);

      for(const job of jobs){
        if(job.blocked||
           job.role!=='team_member'||
           job.assignee_id!==job.recipient_id||
           Number(job.current_assignment_version)!==Number(job.assignment_version)||
           job.project_status!=='active'||
           !activeStatuses.has(job.status)){
          await c.execute(`
            UPDATE team_task_mail SET delivery_status='cancelled'
            WHERE id=?
          `,[job.id]);

          continue;
        }

        const label={
          assigned:'New task assigned',
          updated:'Task assignment updated',
          due:'Task due today',
          overdue:'Overdue task reminder',
          manual:'Task reminder'
        }[job.event_type]||'Task reminder';

        try{
          console.info('[Team Mail] Delivery started',{
            jobId:job.id,
            taskId:job.task_id,
            event:job.event_type,
            attempt:Number(job.attempts)+1
          });

          const result=await transport.sendMail({
            from,
            to:job.email,
            subject:label+' | Quality Copilot',
            text:[
              'Hello '+job.name+',',
              '',
              label+'.',
              '',
              'Project: '+job.project_title,
              'Task: '+job.title,
              'Assigned date: '+job.workDate,
              'Due date: '+(job.dueDate||job.workDate),
              '',
              job.instructions,
              '',
              'Sign in to your existing Quality Copilot application to view and update your task.',
              appUrl,
              '',
              'Quality Copilot'
            ].filter(Boolean).join('\n')
          });

          const expectedRecipient=String(job.email).trim().toLowerCase();
          const acceptedRecipients=(result.accepted||[])
            .map(email=>String(email).trim().toLowerCase());

          console.info('[Team Mail] SMTP result',{
            jobId:job.id,
            taskId:job.task_id,
            event:job.event_type,
            attempt:Number(job.attempts)+1,
            recipient:expectedRecipient.replace(/^(.).*(@.*)$/,'$1***$2'),
            recipientAccepted:acceptedRecipients.includes(expectedRecipient),
            acceptedCount:acceptedRecipients.length,
            rejectedCount:result.rejected?.length||0,
            responseCode:String(result.response||'').match(/^\d{3}/)?.[0]||null,
            providerId:String(result.response||'').match(/\bids=([a-zA-Z0-9_-]+)/)?.[1]||null,
            messageId:result.messageId||null
          });

          if(!acceptedRecipients.includes(expectedRecipient)){
            throw Object.assign(
              Error('Mail recipient was not accepted.'),
              {code:'ERECIPIENT'}
            );
          }

          await c.execute(`
            UPDATE team_task_mail
            SET delivery_status='sent',sent_at_ms=?,attempts=attempts+1
            WHERE id=?
          `,[Date.now(),job.id]);
        }catch(error){
          const attempts=Number(job.attempts)+1;

          const responseCode=Number(error.responseCode)||0;
          const permanentFailure=responseCode>=500
            &&responseCode<600
            &&responseCode!==503;

          const nextStatus=permanentFailure||attempts>=5
            ?'failed':'retry';

          const smtpResponse=String(error.response||'')
            .replace(/https?:\/\/\S+/gi,'[redacted-url]')
            .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,'[redacted-email]')
            .replace(/[\r\n\t]/g,' ')
            .slice(0,600);

          console.error('[Team Mail] Delivery failed',{
            jobId:job.id,
            taskId:job.task_id,
            event:job.event_type,
            attempt:attempts,
            code:error.code||error.name,
            responseCode:responseCode||null,
            command:error.command||null,
            smtpResponse,
            permanentFailure,
            nextStatus
          });

          await c.execute(`
            UPDATE team_task_mail
            SET delivery_status=?,attempts=?,next_attempt_at_ms=?
            WHERE id=?
          `,[
            nextStatus,
            attempts,
            Date.now()+Math.min(3600000,60000*2**attempts),
            job.id
          ]);
        }
      }
    }finally{
      try{
        if(locked){
          await c.query(`
            SELECT RELEASE_LOCK(CONCAT(DATABASE(),':team-mail'))
          `);
        }
      }finally{
        c.release();
      }
    }
  }

  return {
    admin,
    snapshot,
    memberWorkspace,
    memberNotifications,
    sharedBoard,
    permanentBoard,
    timeClock,
    progress,
    mailTick
  };
}

export function startTeamMailWorker(service){
  let busy=false;

  async function tick(){
    if(busy)return;

    busy=true;

    try{
      await service.mailTick();
    }catch(error){
      console.warn('Team mail worker:',error.code??error.name);
    }finally{
      busy=false;
    }
  }

  const timer=setInterval(tick,30000);

  timer.unref();

  void tick();

  return ()=>clearInterval(timer);
}