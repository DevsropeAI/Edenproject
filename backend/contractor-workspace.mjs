import {publicProject} from './project-request.mjs';
const parse=value=>typeof value==='string'?JSON.parse(value):value??{};
export async function contractorWorkspace(db,user){
  if(user.role!=='contractor')throw Object.assign(Error('Contractor access required.'),{status:403});
  const [rows]=await db.execute(`SELECT b.*,c.name AS customer_name FROM bookings b
    LEFT JOIN users c ON c.id=b.customer_id
    WHERE COALESCE(b.contractor_id,b.assigned_contractor_id)=? ORDER BY b.id DESC`,[user.id]);
  return {account:{id:user.id,email:user.email??'',name:user.name??''},records:rows.filter(row=>(row.contractor_id||row.assigned_contractor_id)===user.id&&!parse(row.details).customerDeleted).map(row=>{
    const d=parse(row.details),w=d.adminWorkflow??{},q=d.customerQuotation;
    return {id:String(row.id),title:w.projectName||d.serviceTitle||d.service||'Service request',
      stage:w.stage==='project'?'project':'lead',workflowStatus:w.status||(w.stage==='project'?'Open':'New'),statusColor:w.statusColor??'#D6B34B',bookingStatus:row.status,
      customerName:row.customer_name||d.contactName||'Customer',
      convertedAt:w.convertedAt??null,assignmentNote:row.admin_note??'',
      request:{...publicProject(d),serviceTitle:d.serviceTitle??d.service,
        contactName:d.contactName??row.customer_name??'',contactPhone:d.contactPhone??'',additionalComments:d.additionalComments??'',
        property:{address:d.property?.address??'',type:d.property?.type??'',notes:d.property?.notes??'',photo:d.property?.photo??null},
        notes:d.notes??'',referencePhoto:d.referencePhoto??null,scheduledDate:d.scheduledDate??null,
        questionnaire:d.questionnaire??null},
      quotation:q?{status:q.status,number:q.number,note:q.note??'',currency:q.currency??'CAD',
        totalCents:q.totalCents??q.budgetCents??null,lineItems:q.lineItems??[],createdAt:q.createdAt}:null,
      tasks:(w.tasks??[]).filter(task=>task.contractorId===user.id).map(task=>({id:task.id,title:task.title,
        instructions:task.instructions,phase:task.phase??'General',status:task.status,startsAt:task.startsAt,endsAt:task.endsAt,timeZone:task.timeZone,workDate:task.workDate??null,createdAt:task.createdAt??null,completedAt:task.completedAt??null}))};
  })};
}
