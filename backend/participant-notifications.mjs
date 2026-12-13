const parse=v=>typeof v==='string'?JSON.parse(v):v??{};
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
export function participantEvents(rows,role,accountId){
  const items=[];
  for(const row of rows){
    const d=parse(row.details);if(d.customerDeleted)continue;
    const owner=row.contractor_id||row.assigned_contractor_id;
    if(role==='contractor'&&(!owner||(accountId&&owner!==accountId)))continue;
    const service=d.serviceTitle??d.service??'Service';
    const add=(id,category,title,at,path,message)=>{const date=new Date(at??d.date??0);items.push({id,category,title,service,bookingId:row.id,createdAt:Number.isNaN(date.valueOf())?null:date.toISOString(),path,message});};
    if(role==='customer'){
      const q=d.customerQuotation;
      if(q?.id)add(`quote:${q.id}`,'quotations',`Quotation ${q.number??''} · ${service}`,q.createdAt,`/quotations/${row.id}`,q.status==='pending'?'Review and approve or reject your quotation.':`Quotation ${q.status}.`);
      for(const n of d.customerNotices??[])add(`progress:${row.id}:${n.version}`,'jobs',`${service} · Job update`,n.at,`/bookings/${row.id}`,({accepted:'Your contractor accepted the job.',enRoute:'Your contractor is on the way.',arrived:'Your contractor has arrived.',working:'Work has started.',submitted:'Work is ready for your approval.',completed:'Your job is complete.',searching:'Waiting for a new contractor assignment.',cancelled:'Your request was cancelled.'})[n.status]??'Your request was updated.');
    }
    const a=d.assignmentEmail;
    if(a?.id&&(row.assigned_contractor_id||row.contractor_id))add(`assignment:${a.id}`,'jobs',`${role==='customer'?'Contractor assigned':'New job assignment'} · ${service}`,row.assigned_at??a.createdAt??d.date,role==='customer'?`/bookings/${row.id}`:`/contractor-work/${row.id}`,role==='customer'?'Admin assigned a contractor. Open the request for the latest progress.':'Admin assigned work to you. Open Leads or Projects to view it.');
    if(role==='customer'&&row.status==='searching'&&a?.id&&!row.assigned_contractor_id&&!row.contractor_id)add(`returned:${a.id}`,'jobs',`Waiting for reassignment � ${service}`,(d.customerNotices??[]).at(-1)?.at??a.createdAt,`/bookings/${row.id}`,'The contractor is no longer assigned. Admin will assign another contractor.');
    if(role==='contractor'&&d.adminUpdate?.id)add(`update:${d.adminUpdate.id}`,'jobs',`Job details updated · ${service}`,d.adminUpdate.createdAt,`/job-details/${row.id}`,'Open the job to review the updated information.');
    if(role==='contractor'){
      for(const event of d.contractorEvents??[]){if(event.contractorId===owner)add(event.id,event.category,event.title,event.createdAt,'/contractor-work/'+row.id,event.message);}
      const known=new Set(items.map(item=>item.id));
      const q=d.customerQuotation;
      if(q?.id&&!known.has('estimate:'+q.id))add('estimate:'+q.id,'quotations','Estimate available · '+service,q.createdAt,'/contractor-work/'+row.id,'View the estimate for your assigned work.');
      const w=d.adminWorkflow??{};
      if(w.stage==='project'&&w.convertedAt&&!(d.contractorEvents??[]).some(e=>e.contractorId===owner&&e.title==='Lead converted to project'))add('project:'+row.id+':'+w.convertedAt,'projects','Lead converted to project',w.convertedAt,'/contractor-work/'+row.id,w.projectName||service);
      for(const task of w.tasks??[]){const id='task:'+task.id+':'+(task.updatedAt??task.createdAt??'initial');if(task.contractorId===owner&&!known.has(id)&&!(d.contractorEvents??[]).some(e=>e.contractorId===owner&&e.entityId===task.id))add(id,'schedules','Task scheduled · '+task.title,task.updatedAt??task.createdAt,'/contractor-work/'+row.id,task.instructions||'Open the task to view its schedule.');}
    }

  }
  return [...new Map(items.map(item=>[item.id,item])).values()].sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))||b.bookingId-a.bookingId);
}
export async function participantNotifications({method,user,run,read}){
  if(!['customer','contractor'].includes(user.role))fail(403,'Account access required.');
  const rows=await run(`SELECT id,status,details,assigned_at,assigned_contractor_id,contractor_id FROM bookings WHERE ${user.role==='customer'?'customer_id=?':'COALESCE(contractor_id,assigned_contractor_id)=?'} ORDER BY id DESC LIMIT 500`,...user.role==='customer'?[user.id]:[user.id]);
  const items=participantEvents(rows,user.role,user.id);
  if(method==='POST'){
    const body=await read();
    if(!Array.isArray(body.ids)||!body.ids.length||body.ids.length>100||body.ids.some(id=>typeof id!=='string'||!items.some(item=>item.id===id)))fail(400,'Choose your notifications to mark as read.');
    const receipts=Object.fromEntries(body.ids.map(id=>[id,new Date().toISOString()]));
    const patch=JSON.stringify({inboxReads:{[user.role]:receipts}});
    await run('INSERT INTO preferences (user_id,details) VALUES (?,?) ON DUPLICATE KEY UPDATE details=JSON_MERGE_PATCH(details,?)',user.id,patch,patch);
    return {read:true};
  }
  if(method!=='GET')fail(405,'Method not allowed.');
  const [preferences]=await run('SELECT details FROM preferences WHERE user_id=?',user.id);
  const seen=parse(preferences?.details).inboxReads?.[user.role]??{};
  const result=items.map(item=>({...item,readAt:seen[item.id]??null}));
  return {items:result,unread:result.filter(item=>!item.readAt).length};
}
