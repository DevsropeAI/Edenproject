export async function liveJourneys(run){
  const cutoff=Date.now()-30000;
  const rows=await run(`SELECT b.id,b.details,u.id AS contractor_id,u.name AS contractor_name,
    customer.name AS customer_name,l.latitude,l.longitude,l.shared_at
    FROM booking_locations l JOIN bookings b ON b.id=l.booking_id
    JOIN users u ON u.id=b.contractor_id LEFT JOIN users customer ON customer.id=b.customer_id
    WHERE b.status='enRoute' AND l.shared_at>=? ORDER BY l.shared_at DESC LIMIT 100`,cutoff);
  return {journeys:rows.filter(row=>Number(row.shared_at)>=cutoff&&Number.isFinite(row.latitude)&&Number.isFinite(row.longitude)).map(row=>{
    const d=typeof row.details==='string'?JSON.parse(row.details):row.details??{};
    return {id:row.id,contractorId:row.contractor_id,contractorName:row.contractor_name,
      customerName:d.contactName||row.customer_name||'Customer',destination:d.property?.address??'Service property',
      latitude:row.latitude,longitude:row.longitude,sharedAt:Number(row.shared_at)};
  })};
}
