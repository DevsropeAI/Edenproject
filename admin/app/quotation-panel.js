'use client';
import ProjectAnswers from './project-answers';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {sendItemizedQuotation,resendQuotation} from './actions';

export function priceCents(value){
  if(!/^\d{1,7}(?:\.\d{1,2})?$/.test(value))return null;
  const [whole,fraction='']=value.split('.');
  return Number(whole)*100+Number(fraction.padEnd(2,'0'));
}
const money=value=>'CAD '+(value/100).toFixed(2);
export default function QuotationPanel({records,services}){
  const [tab,setTab]=useState('all');
  const choices=[['all','All'],['new','Awaiting quotation'],['pending','Pending approval'],['approved','Approved'],['rejected','Rejected']];
  const status=record=>record.customerQuotation?.status??'new';
  const visible=records.filter(record=>tab==='all'||status(record)===tab);
  return <>
    <p>Prepare an itemized quotation for each service request. Sending a quotation does not assign a contractor or remove the request from Service requests.</p>
    <div className="quotation-tabs" role="group" aria-label="Quotation status">{choices.map(([key,label])=><button type="button" key={key} aria-pressed={tab===key} onClick={()=>setTab(key)}>{label} ({records.filter(record=>key==='all'||status(record)===key).length})</button>)}</div>
    {!visible.length&&<p>No quotations in this view.</p>}
    {visible.map(record=><QuotationEditor key={record.id+':'+record.version} record={record} services={services} expanded={visible.length===1}/>)}
  </>;
}
function QuotationEditor({record,services,expanded}){
  const q=record.customerQuotation;
  const [rows,setRows]=useState(q?.lineItems?.map(item=>({name:item.name,price:(item.priceCents/100).toFixed(2),custom:!services.some(service=>service.title===item.name)}))??[{name:record.serviceTitle??record.title.replace(/ #\d+$/,''),price:q?.budgetCents!=null?(q.budgetCents/100).toFixed(2):'',custom:!services.some(service=>service.title===(record.serviceTitle??record.title.replace(/ #\d+$/,'')))}]);
  const [note,setNote]=useState(q?.note??''),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[failed,setFailed]=useState(false);
  const router=useRouter();
  const amounts=rows.map(row=>priceCents(row.price));
  const total=amounts.reduce((sum,amount)=>sum+(amount??0),0);
  const readOnly=record.assigned||['completed','cancelled'].includes(record.status);
  const change=(index,key,value)=>setRows(previous=>previous.map((row,i)=>i===index?{...row,[key]:value}:row));
  async function send(event){
    event.preventDefault();if(busy)return;
    setBusy(true);setMessage('');setFailed(false);
    try{
      const result=await sendItemizedQuotation(record.id,record.version,rows.map((row,index)=>({name:row.name,priceCents:amounts[index]})),note);
      if(!result.ok)throw Error(result.message);
      setMessage(result.emailStatus==='sent'?'Quotation sent to the customer dashboard and email.':'Quotation is available in the customer dashboard, but email was not delivered. Check SMTP settings or retry the email.');
      setFailed(result.emailStatus!=='sent');router.refresh();
    }catch(error){setFailed(true);setMessage(error.message||'Could not send quotation.');}finally{setBusy(false);}
  }
  return <article className="quotation-request" id={'quotation-'+record.id}>
    <header><div><span className="request-eyebrow">Service request #{record.id}</span><h3>{record.title}</h3><p>{record.contactName??record.detail}</p><p>{record.property?.address??record.address}</p></div><strong className="quotation-status">{q?`Quotation ${q.number} - ${q.status}`:'New request - send a quotation'}</strong></header>
    {record.purpose&&<p>{record.purpose}</p>}
    <details><summary>View customer request details</summary><ProjectAnswers data={record}/></details>
    {q&&<p>Latest quotation: {money(q.totalCents??q.budgetCents??0)} · Email: {q.emailStatus??'Not sent'}</p>}
    {q?.status==='rejected'&&<p role="status">The customer rejected this quotation. Update the services or prices below and send a new revision.</p>}
    {q?.status==='approved'&&<p role="status">Customer approved. Assign a contractor from Service requests.</p>}
    <details open={expanded}><summary>{readOnly?'View quotation':'Prepare / revise quotation'}</summary>
      <form onSubmit={send}>
        <fieldset disabled={busy||readOnly} style={{border:0,padding:0,margin:0}}>
          <div className="quotation-lines">{rows.map((row,index)=><div className="quotation-line" key={index}>
            <div className="quotation-service-picker"><label>Service / additional work<select required value={row.custom?'__custom':row.name} onChange={event=>{const custom=event.target.value==='__custom';setRows(previous=>previous.map((value,i)=>i===index?{...value,custom,name:custom?'':event.target.value}:value));}}><option value="" disabled>Select a service</option>{services.map(service=><option key={service.id} value={service.title}>{service.title}{service.status==='Inactive'?' (inactive)':''}</option>)}<option value="__custom">Custom service / work</option></select></label>{row.custom&&<label>Describe additional work<input required maxLength={160} value={row.name} onChange={event=>change(index,'name',event.target.value)} placeholder="Enter custom service or work"/></label>}</div>
            <label>Price (CAD)<input required inputMode="decimal" pattern="[0-9]{1,7}(\.[0-9]{1,2})?" value={row.price} onChange={event=>change(index,'price',event.target.value)} placeholder="0.00"/></label>
            <button type="button" className="quotation-remove" disabled={rows.length===1} onClick={()=>setRows(previous=>previous.filter((_,i)=>i!==index))} aria-label={'Remove service '+(index+1)}>Remove</button>
          </div>)}</div>
          <button type="button" className="button-primary quotation-add" disabled={rows.length>=50} onClick={()=>setRows(previous=>[...previous,{name:'',price:'',custom:false}])}>+ Add service / work</button>
          <label className="quotation-note">Note to customer (optional)<textarea value={note} maxLength={2000} rows={3} onChange={event=>setNote(event.target.value)}/></label>
          <div className="quotation-total"><span>Quotation total (CAD)</span><strong>{money(total)}</strong></div>
          {!readOnly&&<button type="submit" className="button-primary quotation-send" disabled={amounts.some(amount=>amount==null||amount<1)||total>100000000}>{busy?'Sending…':q?'Send revised quotation':'Send quotation'}</button>}
        </fieldset>
      </form>
    </details>
    {q?.status==='pending'&&q.emailStatus!=='sent'&&<button type="button" disabled={busy} onClick={async()=>{setBusy(true);try{const result=await resendQuotation(String(record.id));setMessage(result.message);setFailed(!result.ok);router.refresh();}finally{setBusy(false);}}}>Retry quotation email</button>}
    {message&&<p role={failed?'alert':'status'}>{message}</p>}
    <a className="button-primary quotation-open-request" href={'/?'+new URLSearchParams({section:record.assigned?'Orders':'ServiceRequests',search:'#'+record.id})+'#'+(record.assigned?'record-':'request-')+record.id}>{record.assigned?'Open assigned order':'Open service request / assign contractor'}</a>
  </article>;
}
