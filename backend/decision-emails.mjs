import {quotationSnapshot} from './booking-emails.mjs';
import {createHash} from 'node:crypto';
const parse=v=>typeof v==='string'?JSON.parse(v):v;
// Only successful, committed decisions reach this hook. Receipts are separate
// from booking versions so mail delivery cannot undo an accepted decision.
export function createDecisionEmails(db,send){
  return async(path,body,result)=>{
    const match=/^\/api\/bookings\/(\d+)(\/quotation)?$/.exec(path);
    if(!match)return;
    const quotation=Boolean(match[2]);
    if(quotation?!['approved','rejected'].includes(result?.status):!((body?.action==='accept'&&result?.status==='accepted')||(body?.action==='decline'&&result?.declined===true)))return;
    const [[row]]=await db.execute('SELECT details,customer_id,contractor_id,assigned_contractor_id FROM bookings WHERE id=?',[Number(match[1])]);
    if(!row)return;
    const d=parse(row.details),revision=quotation?d.customerQuotation?.id:d.assignmentEmail?.id;
    if(!revision)return;
    const decision=quotation?result.status:body.action==='accept'?'accepted':'rejected';
    const key=createHash('sha256').update(`${quotation?'quotation':'assignment'}:${revision}:${decision}`).digest('hex');
    const jsonPath=`$.decisionEmails."${key}"`;
    const [claim]=await db.execute("UPDATE bookings SET details=JSON_SET(JSON_SET(details,'$.decisionEmails',CASE WHEN JSON_TYPE(JSON_EXTRACT(details,'$.decisionEmails'))='OBJECT' THEN JSON_EXTRACT(details,'$.decisionEmails') ELSE JSON_OBJECT() END),?, 'pending') WHERE id=? AND JSON_EXTRACT(details,?) IS NULL",[jsonPath,Number(match[1]),jsonPath]);
    if(!claim.affectedRows)return;
    let status=send?'sent':'unavailable';
    try {
    const contractorId=row.contractor_id??row.assigned_contractor_id??d.assignmentEmail?.contractorId;
    let customerAccount,contractorAccount;
    if(send&&(row.customer_id||contractorId)){const [accounts]=await db.execute('SELECT id,name,email,phone FROM users WHERE id IN (?,?)',[row.customer_id??null,contractorId??null]);customerAccount=accounts.find(account=>account.id===row.customer_id);contractorAccount=accounts.find(account=>account.id===contractorId);}
    const customer={name:d.contactName??customerAccount?.name,email:customerAccount?.email,phone:d.contactPhone??customerAccount?.phone};
    const snapshot=quotationSnapshot(d,quotation?d.customerQuotation.patch:{});if(quotation&&d.customerQuotation.lineItems)snapshot.quotationLineItems=d.customerQuotation.lineItems;
    if(send)await send({bookingId:Number(match[1]),service:d.serviceTitle??d.service,kind:quotation?'quotation':'assignment',decision,number:d.customerQuotation?.number,customer,contractor:contractorAccount?{name:contractorAccount.name,email:contractorAccount.email,phone:contractorAccount.phone}:undefined,snapshot});}
    catch(error){status='failed';console.warn('[Quality Copilot Mail] decision failed',{code:error.code??'SEND_FAILED',responseCode:error.responseCode??null,bookingId:Number(match[1])});}
    await db.execute('UPDATE bookings SET details=JSON_SET(details,?,?) WHERE id=?',[jsonPath,status,Number(match[1])]);
  };
}
