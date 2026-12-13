const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
// Contractors can complete their own current tasks. Scheduling and editing remain admin-only.
export async function completeContractorTask(db,user,bookingId,taskId){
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
    if(task.status!=='completed'){
      task.status='completed';task.completedAt=new Date().toISOString();task.completedBy=user.id;task.updatedAt=task.completedAt;
      await c.execute('UPDATE bookings SET details=?,version=version+1 WHERE id=?',[JSON.stringify(details),bookingId]);
    }
    await c.commit();return {status:'completed',completedAt:task.completedAt};
  }catch(error){await c.rollback();throw error;}finally{c.release();}
}
