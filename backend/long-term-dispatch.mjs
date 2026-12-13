import {appendContractorEvent} from './contractor-events.mjs';
import {randomUUID} from 'node:crypto';
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};

// Called only after admin authentication in server.mjs. Use the booking lock to
// serialize assignment against customer edits/deletes and other administrators.
export async function assignLongTerm(db,id,body) {
  if(body.action!=='assign'||typeof body.contractorId!=='string'||!/^[a-f0-9]{64}$/.test(body.contractorId))fail(400,'Choose a contractor.');
  if(body.note!=null&&(typeof body.note!=='string'||body.note.length>2000))fail(400,'Keep the admin note under 2,000 characters.');
  const c=await db.getConnection();
  try {
    await c.beginTransaction();
    const [[row]]=await c.execute('SELECT * FROM bookings WHERE id=? FOR UPDATE',[id]);
    const details=typeof row?.details==='string'?JSON.parse(row.details):row?.details;
    if(!row||details.customerDeleted||row.contractor_id||row.assigned_contractor_id)fail(409,'This request is no longer awaiting assignment.');
    const [[contractor]]=await c.execute('SELECT id FROM users WHERE id=? AND contractor=1 AND blocked=0 FOR UPDATE',[body.contractorId]);
    if(!contractor)fail(404,'Contractor unavailable.');
    // No work-city or service restriction: the admin explicitly chooses who sees it.
    // A new assignment can invite a contractor who previously declined/released it.
    details.releasedBy=(details.releasedBy??[]).filter(value=>value!==body.contractorId);
    details.assignmentEmail={id:randomUUID(),contractorId:body.contractorId,status:'pending',createdAt:new Date().toISOString()};
    appendContractorEvent(details,{contractorId:body.contractorId,category:'jobs',title:'New lead assigned',message:details.serviceTitle??details.service??'Open your assigned lead.',id:'assignment:'+details.assignmentEmail.id,createdAt:details.assignmentEmail.createdAt});
    await c.execute('DELETE FROM declined_jobs WHERE booking_id=? AND contractor_id=?',[id,body.contractorId]);
    const [result]=await c.execute("UPDATE bookings SET details=?,dispatch_status='assigned',assigned_contractor_id=?,assigned_at=NOW(),admin_note=?,version=version+1 WHERE id=? AND version=? AND contractor_id IS NULL AND assigned_contractor_id IS NULL",[JSON.stringify(details),body.contractorId,body.note?.trim()||null,id,row.version]);
    if(!result.affectedRows)fail(409,'This request changed. Refresh and try again.');
    await c.commit();
    return {status:'assigned'};
  }catch(error){await c.rollback();throw error;}finally{c.release();}
}
