import {appendContractorEvent} from './contractor-events.mjs';
import {quotationItems} from './quotation-items.mjs';
import { randomUUID } from 'node:crypto';
import { validateAdminPatch } from './admin-booking-updates.mjs';
import { applyAdminPatch } from './booking-update-data.mjs';
import {quotationSnapshot} from './booking-emails.mjs';
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
const parse = value => typeof value === 'string' ? JSON.parse(value) : value;

export function createCustomerQuotations(db, sendEmail) {
  async function deliver(id, quotationId) {
    const [[row]] = await db.execute('SELECT b.details,u.email FROM bookings b JOIN users u ON u.id=b.customer_id WHERE b.id=?', [id]);
    const details=row&&parse(row.details);
    const quotation = details?.customerQuotation;
    if (!quotation || quotation.id !== quotationId || quotation.status!=='pending') return 'superseded';
    let status = sendEmail ? 'sent' : 'unavailable';
    const proposed=applyAdminPatch(details,quotation.patch);
    try { if (sendEmail) await sendEmail(row.email, { bookingId: id, ...quotation,
      snapshot:quotation.snapshot??quotationSnapshot(details,quotation.patch),
      propertyPhoto:proposed.property?.photo,referencePhoto:proposed.referencePhoto }); }
    catch(error) { status = 'failed'; console.warn('[Quality Copilot Mail] quotation failed',{bookingId:id,code:error.code??'SEND_FAILED',responseCode:error.responseCode??null}); }
    await db.execute(`UPDATE bookings SET details=JSON_SET(details,'$.customerQuotation.emailStatus',?)
      WHERE id=? AND JSON_UNQUOTE(JSON_EXTRACT(details,'$.customerQuotation.id'))=?`, [status,id,quotationId]);
    return status;
  }
  return {
    async propose(id, body) {
      if (!Number.isSafeInteger(body.version) || body.version < 0) fail(400, 'Refresh this request before editing.');
      if (body.quotationNote != null && (typeof body.quotationNote !== 'string' || body.quotationNote.length > 2000)) fail(400, 'Keep the quotation note under 2,000 characters.');
      const c = await db.getConnection();
      let quotation;
      try {
        await c.beginTransaction();
        const [[row]] = await c.execute('SELECT * FROM bookings WHERE id=? FOR UPDATE', [id]);
        if (!row) fail(404, 'Booking unavailable.');
        const details = parse(row.details);
        if (details.customerDeleted) fail(409, 'This job is read-only.');
        if (row.version !== body.version) fail(409, 'This request changed. Refresh before sending a quotation.');
        const priced=body.lineItems===undefined?null:quotationItems(body.lineItems);
        const input = priced ? {estimatedBudgetCents:priced.totalCents} : body.patch ?? {};
        if (typeof input !== 'object' || Array.isArray(input)) fail(400, 'Check the proposed changes.');
        const patch = Object.keys(input).length ? await validateAdminPatch(input, details, c) : {};
        const snapshot=quotationSnapshot(details,patch);
        if(priced)snapshot.quotationLineItems=priced.items;
        quotation = { ...(priced?{lineItems:priced.items,totalCents:priced.totalCents}:{}), id: randomUUID(), status: 'pending', number: (details.quotationNumber ?? 0) + 1,
          createdAt: new Date().toISOString(), patch, note: body.quotationNote?.trim() ?? '', emailStatus: 'pending',
          budgetCents: patch.estimatedBudgetCents ?? details.estimatedBudgetCents ?? null, currency: 'CAD',snapshot };
        const previous = details.customerQuotation;
        const history = [...(details.quotationHistory ?? []), ...(previous ? [{id:previous.id,number:previous.number,status:previous.status,createdAt:previous.createdAt,reviewedAt:previous.reviewedAt,budgetCents:previous.budgetCents}] : [])].slice(-20);
        const next = { ...details, quotationNumber: quotation.number, quotationHistory: history, customerQuotation: quotation };
        appendContractorEvent(next,{contractorId:row.contractor_id||row.assigned_contractor_id,category:'quotations',title:'Estimate issued',message:'Estimate '+quotation.number+' is available for your assigned work.',id:'estimate:'+quotation.id,createdAt:quotation.createdAt});
        await c.execute('UPDATE bookings SET details=?,version=version+1 WHERE id=? AND version=?', [JSON.stringify(next),id,row.version]);
        await c.commit();
      } catch (error) { await c.rollback(); throw error; } finally { c.release(); }
      let emailStatus;
      try { emailStatus = await deliver(id, quotation.id); }
      catch { emailStatus = 'failed'; }
      return { status: 'pending', revisionId: quotation.id, emailStatus, version: body.version + 1 };
    },
    async resend(id) {
      const [[row]] = await db.execute('SELECT details FROM bookings WHERE id=?', [id]);
      const q = row && parse(row.details).customerQuotation;
      if (!q || q.status !== 'pending') fail(409, 'There is no pending quotation to email.');
      return { emailStatus: await deliver(id,q.id) };
    },
    async review(user, id, body) {
      if (user.role !== 'customer') fail(403, 'Customer access required.');
      if (!['approve','reject'].includes(body.decision) || typeof body.revisionId !== 'string') fail(400, 'Choose approve or reject for this quotation.');
      const c = await db.getConnection();
      try {
        await c.beginTransaction();
        const [[row]] = await c.execute('SELECT * FROM bookings WHERE id=? AND customer_id=? FOR UPDATE', [id,user.id]);
        if (!row) fail(404, 'Booking unavailable.');
        const details = parse(row.details), q = details.customerQuotation;
        if (!q || q.id !== body.revisionId || details.customerDeleted) fail(409, 'This quotation is no longer available.');
        const status = body.decision === 'approve' ? 'approved' : 'rejected';
        if (q.status === status) { await c.commit(); return {status}; }
        if (q.status !== 'pending') fail(409, 'This quotation has already been reviewed.');
        const next = body.decision === 'approve' ? applyAdminPatch(details, q.patch) : {...details};
        if(body.decision==='approve'&&q.lineItems)next.quotationLineItems=q.lineItems;
        next.customerQuotation = {...q,status,reviewedAt:new Date().toISOString()};
        appendContractorEvent(next,{contractorId:row.contractor_id||row.assigned_contractor_id,category:'quotations',title:'Estimate '+status,message:'The customer '+status+' estimate '+(q.number??'')+'.',id:'estimate:'+q.id+':'+status});
        await c.execute('UPDATE bookings SET details=?,version=version+1 WHERE id=? AND version=?',[JSON.stringify(next),id,row.version]);
        await c.commit(); return {status};
      } catch (error) { await c.rollback(); throw error; } finally { c.release(); }
    },
  };
}
