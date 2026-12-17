const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
// Contractors can progress their own current tasks.
// Scheduling, cancellation and reopening remain admin-only.
export function completeContractorTask(db,user,bookingId,taskId){
  return updateContractorTask(db,user,bookingId,taskId,'completed');
}

export function startContractorTask(db,user,bookingId,taskId){
  return updateContractorTask(db,user,bookingId,taskId,'in_progress');
}

async function updateContractorTask(db,user,bookingId,taskId,target){
  if(user.role!=='contractor')fail(403,'Contractor access required.');
  const c=await db.getConnection();
  try{
    await c.beginTransaction();
    const [[row]]=await c.execute('SELECT * FROM bookings WHERE id=? FOR UPDATE',[bookingId]);
    if(!row||(row.contractor_id||row.assigned_contractor_id)!==user.id)fail(404,'Task unavailable.');
    const details=typeof row.details==='string'?JSON.parse(row.details):structuredClone(row.details??{});
    const workflow=details.adminWorkflow;
    const task=workflow?.tasks?.find(t=>t.id===taskId&&t.contractorId===user.id);
    if(details.customerDeleted||workflow?.stage!=='project'||!task)fail(404,'Task unavailable.');
    if(task.status==='cancelled')fail(409,'This task was cancelled by your admin.');
    if(target==='in_progress'&&!['scheduled','in_progress'].includes(task.status)){
      fail(409,'Only an active scheduled task can be started.');
    }
    if(task.status!==target){
      const now=new Date().toISOString();
      task.status=target;
      task.updatedAt=now;
      if(target==='completed'){
        task.completedAt=now;
        task.completedBy=user.id;
      }
      const [saved]=await c.execute(
        'UPDATE bookings SET details=?,version=version+1 WHERE id=?',
        [JSON.stringify(details),bookingId]
      );
      if(!saved.affectedRows)fail(409,'This task changed. Refresh and try again.');
    }
    await c.commit();
    return target==='completed'
      ? {status:'completed',completedAt:task.completedAt}
      : {status:'in_progress',updatedAt:task.updatedAt};
  }catch(error){await c.rollback();throw error;}finally{c.release();}
}
