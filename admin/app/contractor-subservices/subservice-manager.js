'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {saveContractorSubservice} from '../onboarding-actions';
export default function SubserviceManager({services,rows}){
 const [message,setMessage]=useState(''),[busy,setBusy]=useState(false);const router=useRouter();
 async function save(event,id){event.preventDefault();const form=event.currentTarget;const data=new FormData(form);setBusy(true);try{const result=await saveContractorSubservice(id,{serviceId:data.get('serviceId'),name:data.get('name'),active:data.get('active')==='true'});setMessage(result.ok?'Saved.':result.message);if(result.ok){router.refresh();if(!id)form.reset();}}finally{setBusy(false);}}
 const fields=row=><><label>Main service<select name="serviceId" required defaultValue={row?.service_id??''}><option value="">Select main service</option>{services.map(service=><option key={service.id} value={service.id}>{service.title}</option>)}</select></label><label>Sub-service name<input name="name" required maxLength={120} defaultValue={row?.name??''}/></label><label>Status<select name="active" defaultValue={row?.active===0?'false':'true'}><option value="true">Active</option><option value="false">Inactive</option></select></label></>;
 return <>{message&&<p role="status">{message}</p>}<h2>Add sub-service</h2><form className="onboarding-subservice-form" onSubmit={event=>save(event,null)}>{fields()}<button className="button-primary" disabled={busy}>Add sub-service</button></form><h2>Existing sub-services</h2>{rows.length?rows.map(row=><form className="onboarding-subservice-form" key={row.id+':'+row.updated_at} onSubmit={event=>save(event,row.id)}>{fields(row)}<button className="button-primary" disabled={busy}>Save</button></form>):<p>No sub-services yet.</p>}</>;
}
