import {quotationSnapshot} from './booking-emails.mjs';
const parse=value=>typeof value==='string'?JSON.parse(value):value;
export function createAssignmentEmails(db,sendEmail) {
  return {
    async send(id) {
      const [[row]]=await db.execute(`SELECT b.status,b.assigned_contractor_id,b.details,u.email FROM bookings b
        JOIN users u ON u.id=b.assigned_contractor_id WHERE b.id=?`,[id]);
      const details=row&&parse(row.details),delivery=details?.assignmentEmail;
      if(!delivery||row.status!=='searching'||delivery.contractorId!==row.assigned_contractor_id)return 'superseded';
      let status=sendEmail?'sent':'unavailable';
      try {if(sendEmail)await sendEmail(row.email,{bookingId:id,snapshot:quotationSnapshot(details)});}
      catch(error) {status='failed';console.warn('[Quality Copilot Mail] assignment failed',{bookingId:id,code:error.code??'SEND_FAILED',responseCode:error.responseCode??null});}
      await db.execute(`UPDATE bookings SET details=JSON_SET(details,'$.assignmentEmail.status',?)
        WHERE id=? AND assigned_contractor_id=? AND JSON_UNQUOTE(JSON_EXTRACT(details,'$.assignmentEmail.id'))=?`,[status,id,delivery.contractorId,delivery.id]);
      return status;
    },
  };
}
