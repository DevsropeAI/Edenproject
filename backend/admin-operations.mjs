import {randomUUID} from 'node:crypto';
const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
const parse=value=>typeof value==='string'?JSON.parse(value):value??{};
const terminal=row=>['completed','cancelled'].includes(row.status);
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
    if(typeof body[key]!=='string'||!/^\d{4}-\d{2}-\d{2}T.*Z$/.test(body[key])||!Number.isFinite(Date.parse(body[key])))fail(400,'Choose valid start and end times.');
  }
  if(Date.parse(body.endsAt)<=Date.parse(body.startsAt))fail(400,'The task must end after it starts.');
  try{new Intl.DateTimeFormat('en',{timeZone:body.timeZone}).format();}catch{fail(400,'Choose a valid time zone.');}
  if(typeof body.timeZone!=='string'||body.timeZone.length>100)fail(400,'Choose a valid time zone.');
  const now=new Date().toISOString();
  return {id:previous?.id??randomUUID(),title,instructions,contractorId,
    startsAt:new Date(body.startsAt).toISOString(),endsAt:new Date(body.endsAt).toISOString(),
    timeZone:body.timeZone,status:body.status,createdAt:previous?.createdAt??now,updatedAt:now};
}

// Used exclusively behind the admin-key boundary. Workflow is independent of
// booking/dispatch status; conversion must never accept a job or bypass quotes.
export function createAdminOperations(db){
  return {
    async list(){
      const [rows]=await db.execute(`SELECT b.*,c.name AS customer_name,
        s.name AS subcontractor_name FROM bookings b
        LEFT JOIN users c ON c.id=b.customer_id
        LEFT JOIN users s ON s.id=COALESCE(b.contractor_id,b.assigned_contractor_id)
        ORDER BY b.id DESC`,[]);
      return {records:rows.filter(row=>!parse(row.details).customerDeleted).map(row=>{
        const d=parse(row.details), workflow=d.adminWorkflow??{};
        return {id:String(row.id),version:row.version,status:row.status,
          stage:workflow.stage==='project'?'project':'lead',
          title:workflow.projectName||d.serviceTitle||d.service||'Service request',
          customerName:row.customer_name||d.contactName||'Customer',
          address:d.property?.address??'',contractorId:row.contractor_id||row.assigned_contractor_id||null,
          contractorName:row.subcontractor_name||null,dispatchStatus:row.dispatch_status,
          quotationStatus:d.customerQuotation?.status??null,
          convertedAt:workflow.convertedAt??null,tasks:workflow.tasks??[]};
      })};
    },
    async mutate(id,body){
      if(!Number.isSafeInteger(body.version)||body.version<0)fail(400,'Refresh the record and try again.');
      if(!['convert','saveTask'].includes(body.action))fail(400,'Unknown workflow action.');
      const c=await db.getConnection();
      try{
        await c.beginTransaction();
        const [[row]]=await c.execute('SELECT * FROM bookings WHERE id=? FOR UPDATE',[id]);
        if(!row)fail(404,'Request unavailable.');
        if(row.version!==body.version)fail(409,'This record changed. Refresh before saving.');
        const details=parse(row.details);
        if(details.customerDeleted||terminal(row))fail(409,'Completed or cancelled requests are read-only.');
        const contractorId=row.contractor_id||row.assigned_contractor_id;
        if(!contractorId)fail(409,'Assign a subcontractor before converting or scheduling work.');
        const [[contractor]]=await c.execute('SELECT id FROM users WHERE id=? AND contractor=1 AND blocked=0 FOR UPDATE',[contractorId]);
        if(!contractor)fail(409,'The assigned subcontractor is unavailable.');
        const workflow={...(details.adminWorkflow??{})};
        if(body.action==='convert'){
          if(workflow.stage==='project')fail(409,'This lead is already a project.');
          if(details.customerQuotation&&details.customerQuotation.status!=='approved')fail(409,'The customer must approve the latest quotation first.');
          workflow.projectName=text(body.projectName,150,true);
          workflow.stage='project';workflow.convertedAt=new Date().toISOString();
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
        const [saved]=await c.execute('UPDATE bookings SET details=?,version=version+1 WHERE id=? AND version=?',[JSON.stringify(details),id,row.version]);
        if(!saved.affectedRows)fail(409,'This record changed. Refresh before saving.');
        await c.commit();return {version:row.version+1,stage:workflow.stage};
      }catch(error){await c.rollback();throw error;}finally{c.release();}
    },
  };
}
