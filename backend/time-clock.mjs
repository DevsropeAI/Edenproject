import {randomUUID} from 'node:crypto';
const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
const parse=x=>typeof x==='string'?JSON.parse(x):x??{};
export function dateOnly(value){
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value)fail(400,'Choose a valid work date.');
  return value;
}
export function elapsedMilliseconds(row,now){
  return Number(row.elapsed_ms)+(row.status==='running'&&row.running_since_ms!=null?Math.max(0,now-Number(row.running_since_ms)):0);
}
export function timeEntry(row,now){
  return {id:row.id,contractorId:row.contractor_id,contractorName:row.contractor_name??'',contractorEmail:row.contractor_email??'',projectId:String(row.booking_id),projectTitle:row.project_title,taskId:row.task_id,taskTitle:row.task_title,subject:row.subject,workDate:row.work_date,timeZone:row.time_zone,status:row.status,elapsedMs:elapsedMilliseconds(row,now),startedAt:Number(row.started_at_ms),runningSince:row.running_since_ms==null?null:Number(row.running_since_ms),stoppedAt:row.stopped_at_ms==null?null:Number(row.stopped_at_ms),createdAt:Number(row.created_at_ms),approvedAt:row.approved_at_ms==null?null:Number(row.approved_at_ms)};
}
export function createTimeClock(db,{enabled=false,now=Date.now}={}){
  const ready=()=>{if(!enabled)fail(503,'Time Clock requires database migration 013.');};
  const worker=user=>{if(user?.role!=='contractor')fail(403,'Contractor access required.');ready();};
  async function transaction(work){const c=await db.getConnection();try{await c.beginTransaction();const result=await work(c);await c.commit();return result;}catch(error){await c.rollback();if(error.code==='ER_DUP_ENTRY')fail(409,'You already have an open timer. Refresh Time Clock to continue.');throw error;}finally{c.release();}}
  async function assignment(c,user,projectId,taskId){
    const [[booking]]=await c.execute('SELECT * FROM bookings WHERE id=? FOR UPDATE',[projectId]);
    const d=parse(booking?.details),w=d.adminWorkflow;
    if(!booking||(booking.contractor_id||booking.assigned_contractor_id)!==user.id||d.customerDeleted||w?.stage!=='project')fail(403,'Choose a project currently assigned to you.');
    const task=taskId?(w.tasks??[]).find(t=>t.id===taskId&&t.contractorId===user.id):null;
    if(taskId&&(!task||['completed','cancelled'].includes(task.status)))fail(409,'Choose an open task assigned to you.');
    return {booking,details:d,task};
  }
  return {
    async list(user,params=new URLSearchParams()){
      if(user)worker(user);else ready();
      const clauses=[],args=[];
      if(user){clauses.push('t.contractor_id=?');args.push(user.id);}
      else if(params.get('contractor')){clauses.push('t.contractor_id=?');args.push(params.get('contractor'));}
      if(params.get('from')){clauses.push('t.work_date>=?');args.push(dateOnly(params.get('from')));}
      if(params.get('to')){clauses.push('t.work_date<=?');args.push(dateOnly(params.get('to')));}
      const [rows]=await db.execute(`SELECT t.*,u.name AS contractor_name,u.email AS contractor_email FROM contractor_time_entries t LEFT JOIN users u ON u.id=t.contractor_id ${clauses.length?'WHERE '+clauses.join(' AND '):''} ORDER BY (t.status IN ('running','paused')) DESC,t.created_at_ms DESC LIMIT 1001`,args);
      const stamp=now();
      const [contractors]=user?[[]]:await db.execute('SELECT id,name,email FROM users WHERE contractor=1 ORDER BY name',[]);
      return {serverNow:stamp,entries:rows.slice(0,1000).map(r=>timeEntry(r,stamp)),contractors,hasMore:rows.length>1000};
    },
    async mutate(user,body){
      worker(user);
      if(!body||typeof body!=='object'||Array.isArray(body))fail(400,'Choose a time-clock action.');
      if(!['start','pause','resume','stop'].includes(body.action))fail(400,'Unknown time-clock action.');
      return transaction(async c=>{
        const stamp=now();
        if(body.action==='start'){
          if(typeof body.subject!=='string'||!body.subject.trim()||body.subject.length>150)fail(400,'Enter a subject for your work.');
          const projectId=Number(body.projectId);if(!Number.isSafeInteger(projectId)||projectId<1)fail(400,'Choose a project.');
          if(body.taskId!=null&&(typeof body.taskId!=='string'||body.taskId.length>64))fail(400,'Choose a valid task.');
          const zone=body.timeZone??'UTC';try{if(typeof zone!=='string'||zone.length>100)throw Error();new Intl.DateTimeFormat('en',{timeZone:zone}).format();}catch{fail(400,'Choose a valid time zone.');}
          const workDate=dateOnly(body.workDate||new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(stamp));
          const [[open]]=await c.execute('SELECT id FROM contractor_time_entries WHERE open_contractor_id=? LIMIT 1',[user.id]);
          if(open)fail(409,'Clock out of your current timer before starting another.');
          const {details,task}=await assignment(c,user,projectId,body.taskId);
          const id=randomUUID();
          await c.execute("INSERT INTO contractor_time_entries (id,contractor_id,booking_id,task_id,subject,project_title,task_title,work_date,time_zone,status,elapsed_ms,started_at_ms,running_since_ms,created_at_ms,updated_at_ms) VALUES (?,?,?,?,?,?,?,?,?,'running',0,?,?,?,?)",[id,user.id,projectId,task?.id??null,body.subject.trim(),details.adminWorkflow.projectName||details.serviceTitle||'Project',task?.title??null,workDate,zone,stamp,stamp,stamp,stamp]);
          return {id,status:'running',serverNow:stamp};
        }
        if(typeof body.id!=='string'||!/^[a-f0-9-]{36}$/.test(body.id))fail(400,'Choose a valid timer.');
        const [[entry]]=await c.execute('SELECT * FROM contractor_time_entries WHERE id=? AND contractor_id=? FOR UPDATE',[body.id,user.id]);
        if(!entry)fail(404,'Timer unavailable.');
        if(['submitted','approved'].includes(entry.status)){
          if(body.action==='stop')return {id:entry.id,status:entry.status,serverNow:stamp};
          fail(409,'This time entry is already closed.');
        }
        if(body.action==='resume'){
          await assignment(c,user,Number(entry.booking_id),entry.task_id);
          if(entry.status==='running')return {id:entry.id,status:entry.status,serverNow:stamp};
        }
        const status=body.action==='stop'?'submitted':body.action==='pause'?'paused':'running';
        await c.execute('UPDATE contractor_time_entries SET status=?,elapsed_ms=?,running_since_ms=?,stopped_at_ms=?,updated_at_ms=? WHERE id=?',[status,elapsedMilliseconds(entry,stamp),status==='running'?stamp:null,status==='submitted'?stamp:null,stamp,entry.id]);
        return {id:entry.id,status,serverNow:stamp};
      });
    },
    async approve(id){
      ready();if(!/^[a-f0-9-]{36}$/.test(id))fail(400,'Invalid time entry.');
      const [result]=await db.execute("UPDATE contractor_time_entries SET status='approved',approved_at_ms=?,updated_at_ms=? WHERE id=? AND status='submitted'",[now(),now(),id]);
      if(!result.affectedRows)fail(409,'Only a submitted entry can be approved. Refresh and try again.');
      return {approved:true};
    },
  };
}
