import {appendContractorEvent} from './contractor-events.mjs';
import {randomUUID} from 'node:crypto';
const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
const parse=value=>typeof value==='string'?JSON.parse(value):value??{};
const text=(value,max,required=false)=>{
  if(typeof value!=='string'||value.length>max||(required&&!value.trim()))fail(400,'Check the task title and instructions.');
  return value.trim();
};
export function validateTask(body,contractorId,previous){
  const title=text(body.title,150,true);
  const instructions=text(body.instructions??'',4000);
  const statuses=['scheduled','in_progress','completed','cancelled'];
  if(!statuses.includes(body.status))fail(400,'Choose a valid task status.');
  for(const key of ['startsAt','endsAt']){
    if(body[key]==null||body[key]==='')continue;
    if(typeof body[key]!=='string'||!/^\d{4}-\d{2}-\d{2}T.*Z$/.test(body[key])||!Number.isFinite(Date.parse(body[key])))fail(400,'Choose valid start and end times.');
  }
  if(body.startsAt&&body.endsAt&&Date.parse(body.endsAt)<=Date.parse(body.startsAt))fail(400,'The task must end after it starts.');
  const workDate=body.workDate||null;
  if(workDate&&(typeof workDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(workDate)||!Number.isFinite(Date.parse(workDate))||new Date(workDate).toISOString().slice(0,10)!==workDate))fail(400,'Choose a valid work date.');
  try{new Intl.DateTimeFormat('en',{timeZone:body.timeZone}).format();}catch{fail(400,'Choose a valid time zone.');}
  if(typeof body.timeZone!=='string'||body.timeZone.length>100)fail(400,'Choose a valid time zone.');
  const now=new Date().toISOString();
  const phase=text(body.phase??previous?.phase??'General',100,true);
  return {id:previous?.id??randomUUID(),title,instructions,phase,contractorId,
    workDate,startsAt:body.startsAt?new Date(body.startsAt).toISOString():null,endsAt:body.endsAt?new Date(body.endsAt).toISOString():null,
    timeZone:body.timeZone,status:body.status,createdAt:previous?.createdAt??now,updatedAt:now,
    ...(body.status==='completed'?{completedAt:previous?.status==='completed'?previous.completedAt??now:now,...(previous?.status==='completed'&&previous.completedBy?{completedBy:previous.completedBy}:{})}:{})};
}

// Used exclusively behind the admin-key boundary. Workflow is independent of
// booking/dispatch status; conversion never accepts a job or approves a quote.
export function createAdminOperations(db){
  return {
    async list(){
      const [rows]=await db.execute(`SELECT b.*,c.name AS customer_name,
        s.name AS subcontractor_name,s.email AS subcontractor_email FROM bookings b
        LEFT JOIN users c ON c.id=b.customer_id
        LEFT JOIN users s ON s.id=COALESCE(b.contractor_id,b.assigned_contractor_id)
        ORDER BY b.id DESC`,[]);
      return {records:rows.filter(row=>!parse(row.details).customerDeleted).map(row=>{
        const d=parse(row.details), workflow=d.adminWorkflow??{};
        return {id:String(row.id),version:row.version,status:row.status,
          stage:workflow.stage==='project'?'project':'lead',workflowStatus:workflow.status||(workflow.stage==='project'?'Open':'New'),statusOptions:workflow.statusOptions??[],statusColor:workflow.statusColor??'#D6B34B',customerQuotation:d.customerQuotation??null,request:d,
          title:workflow.projectName||d.serviceTitle||d.service||'Service request',
          customerName:row.customer_name||d.contactName||'Customer',
          address:d.property?.address??'',contractorId:row.contractor_id||row.assigned_contractor_id||null,
          contractorName:row.subcontractor_name||null,contractorEmail:row.subcontractor_email||null,dispatchStatus:row.dispatch_status,
          quotationStatus:d.customerQuotation?.status??null,
          convertedAt:workflow.convertedAt??null,tasks:workflow.tasks??[],notes:workflow.notes??[],callLogs:workflow.callLogs??[]};
      })};
    },
    async mutate(id,body){
      if(!Number.isSafeInteger(body.version)||body.version<0)fail(400,'Refresh the record and try again.');
      if(!['convert','saveTask','setStatus','addNote','addCallLog'].includes(body.action))fail(400,'Unknown workflow action.');
      const c=await db.getConnection();
      try{
        await c.beginTransaction();
        const [[row]]=await c.execute('SELECT * FROM bookings WHERE id=? FOR UPDATE',[id]);
        if(!row)fail(404,'Request unavailable.');
        if(row.version!==body.version)fail(409,'This record changed. Refresh before saving.');
        const details=parse(row.details);
        if(details.customerDeleted)fail(409,'This customer request was deleted.');
        const contractorId=row.contractor_id||row.assigned_contractor_id;
        if(!contractorId&&['convert','saveTask'].includes(body.action))fail(409,'Assign a subcontractor before converting or scheduling work.');
        const [[contractor]]=contractorId?await c.execute('SELECT id FROM users WHERE id=? AND contractor=1 AND blocked=0 FOR UPDATE',[contractorId]):[[true]];
        if(!contractor)fail(409,'The assigned subcontractor is unavailable.');
        const workflow={...(details.adminWorkflow??{})};
        const previousTask=(workflow.tasks??[]).find(t=>t.id===body.taskId);
        if(['addNote','addCallLog'].includes(body.action)){
          const key=body.action==='addNote'?'notes':'callLogs';
          const entries=[...(workflow[key]??[])];
          if(entries.length>=1000)fail(400,'This record has reached its activity limit.');
          if(typeof body.content!=='string'||!body.content.trim()||body.content.length>10000)fail(400,'Enter text of up to 10,000 characters.');
          const entry={id:randomUUID(),content:body.content.trim(),createdAt:new Date().toISOString(),author:'Admin'};
          if(key==='callLogs'){
            if(!['incoming','outgoing'].includes(body.direction)||!['answered','no_answer','voicemail','busy'].includes(body.outcome))fail(400,'Choose a call direction and outcome.');
            if(typeof body.calledAt!=='string'||!Number.isFinite(Date.parse(body.calledAt)))fail(400,'Choose a valid call time.');
            if(!Number.isInteger(body.durationMinutes)||body.durationMinutes<0||body.durationMinutes>1440)fail(400,'Duration must be between 0 and 1440 minutes.');
            Object.assign(entry,{direction:body.direction,outcome:body.outcome,calledAt:new Date(body.calledAt).toISOString(),durationMinutes:body.durationMinutes,contact:text(body.contact??'',200)});
          }
          entries.push(entry);workflow[key]=entries;
        }else if(body.action==='setStatus'){
          workflow.status=text(body.status,60,true);
          if(typeof body.color!=='string'||!/^#[0-9a-fA-F]{6}$/.test(body.color))fail(400,'Choose a status color.');
          workflow.statusColor=body.color;workflow.statusOptions=[...new Set([...(workflow.statusOptions??[]),workflow.status])].slice(-50);
        }else if(body.action==='convert'){
          if(workflow.stage==='project')fail(409,'This lead is already a project.');
          workflow.projectName=text(body.projectName,150,true);
          workflow.leadStatus='Won';workflow.status='Open';workflow.statusColor='#D6B34B';workflow.stage='project';workflow.convertedAt=new Date().toISOString();
          workflow.tasks=[];
        }else{
          if(workflow.stage!=='project')fail(409,'Convert this lead to a project before scheduling tasks.');
          const tasks=[...(workflow.tasks??[])];
          const index=body.taskId==null?-1:tasks.findIndex(task=>task.id===body.taskId);
          if(body.taskId!=null&&index<0)fail(404,'Task unavailable.');
          if(index<0&&tasks.length>=200)fail(400,'This project has reached its task limit.');
          const task=validateTask(body,contractorId,index<0?null:tasks[index]);
          if(index<0)tasks.push(task);else tasks[index]=task;
          workflow.tasks=tasks;
        }
        details.adminWorkflow=workflow;
        if(body.action==='convert')appendContractorEvent(details,{contractorId,category:'projects',title:'Lead converted to project',message:workflow.projectName+' is now in Projects.'});
        if(body.action==='setStatus')appendContractorEvent(details,{contractorId,category:workflow.stage==='project'?'projects':'jobs',title:'Status updated',message:(workflow.projectName||details.serviceTitle||'Your lead')+' · '+workflow.status});
        if(body.action==='saveTask'){
          const task=body.taskId?workflow.tasks.find(t=>t.id===body.taskId):workflow.tasks.at(-1);
          const scheduleChanged=previousTask?previousTask.startsAt!==task.startsAt||previousTask.endsAt!==task.endsAt||previousTask.workDate!==task.workDate||previousTask.timeZone!==task.timeZone:Boolean(task.startsAt||task.endsAt||task.workDate);
          appendContractorEvent(details,{contractorId,category:scheduleChanged?'schedules':'tasks',title:!previousTask?(scheduleChanged?'New task scheduled':'New task assigned'):scheduleChanged?'Schedule updated':'Task updated',message:task.title+' · '+task.status.replaceAll('_',' '),id:'task:'+task.id+':'+(row.version+1),entityId:task.id,createdAt:task.updatedAt});
        }
        const [saved]=await c.execute('UPDATE bookings SET details=?,version=version+1 WHERE id=? AND version=?',[JSON.stringify(details),id,row.version]);
        if(!saved.affectedRows)fail(409,'This record changed. Refresh before saving.');
        await c.commit();return {version:row.version+1,stage:workflow.stage};
      }catch(error){await c.rollback();throw error;}finally{c.release();}
    },
  };
}
