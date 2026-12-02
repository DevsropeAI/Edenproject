const parse=value=>typeof value==='string'?JSON.parse(value):value??{};
// Admin-only caller. History contains metadata only, never chat or evidence.
export async function contractorActivity(run,id){
  const [worker]=await run('SELECT id,name FROM users WHERE id=? AND contractor=1',id);
  if(!worker)throw Object.assign(new Error('Contractor unavailable.'),{status:404});
  const rows=await run(`SELECT b.id,b.status,b.contractor_id,b.assigned_contractor_id,b.details,
    u.name AS customer_name,l.latitude,l.longitude,l.shared_at
    FROM bookings b LEFT JOIN users u ON u.id=b.customer_id
    LEFT JOIN booking_locations l ON l.booking_id=b.id
    WHERE b.contractor_id=? OR b.assigned_contractor_id=?
      OR JSON_SEARCH(b.details,'one',?,NULL,'$.assignmentHistory[*].contractorId') IS NOT NULL
    ORDER BY b.id DESC`,id,id,id);
  const jobs=rows.map(row=>{
    const d=parse(row.details),current=row.contractor_id===id;
    const history=(d.assignmentHistory??[]).filter(entry=>entry.contractorId===id);
    const sharedAt=Number(row.shared_at)||null;
    const sharing=current&&row.status==='enRoute'&&sharedAt!=null;
    const valid=Number.isFinite(row.latitude)&&Number.isFinite(row.longitude);
    return {id:row.id,service:d.serviceTitle??d.service,status:row.status,
      relationship:current?'Current contractor':row.assigned_contractor_id===id?'Assigned, awaiting acceptance':'Previous contractor',
      customerName:d.contactName||row.customer_name||'Not provided',
      address:d.property?.address??'Not provided',date:d.scheduledDate??d.date??null,
      completed:current&&row.status==='completed',
      previousAssignments:history.map(entry=>({status:entry.status,at:entry.at})),
      tracking:sharing&&valid?{latitude:row.latitude,longitude:row.longitude,sharedAt,
        live:Date.now()-sharedAt<30000,destination:d.property?.pin??null}:null};
  });
  return {contractor:{id:worker.id,name:worker.name},completedCount:jobs.filter(job=>job.completed).length,jobs};
}
