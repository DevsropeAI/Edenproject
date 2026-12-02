'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {updateBookingRequest} from './actions';
import {bookingEditPatch} from './booking-edit-fields.mjs';
import {useReviewQueue} from './review-queue-item';

export default function BookingEditor({record,services=[],reviewQueue=false}){
  const finishQueueReview=useReviewQueue();
  const router=useRouter();const [busy,setBusy]=useState(false);const [reading,setReading]=useState(0);const [message,setMessage]=useState('');const [failed,setFailed]=useState(false);const [images,setImages]=useState({});
  const original=record.request??{};const update=original.adminUpdate;
  const proposal=update?.status==='pending'?update.patch??{}:{};
  const draft={...original,...proposal,property:{...original.property,...proposal.property}};
  const p=draft.property??{},m=p.measurements??{};
  const readOnly=['completed','cancelled'].includes(record.status);
  async function save(patch,finishReview=false){
    setBusy(true);setFailed(false);setMessage('');
    try{const result=await updateBookingRequest(String(record.id),record.version,patch,finishReview);setFailed(!result.ok);setMessage(result.message);if(result.ok){if(finishReview&&result.status==='reviewed')finishQueueReview?.();router.refresh();}}catch{setFailed(true);setMessage('Could not save. Check your connection and refresh the job.');}finally{setBusy(false);}
  }
  if(readOnly)return reviewQueue?<div className="booking-editor"><p>This job is read-only. Approving its review removes it from this queue; it stays in Orders.</p><button className="button-primary" disabled={busy} onClick={()=>save({},true)}>{busy?'Saving…':'Approve review'}</button>{message&&<p role={failed?'alert':'status'}>{message}</p>}</div>:null;
  const field=(key,label,maxLength,value=draft[key]??'',type='text')=><label key={key}>{label}<input name={key} type={type} step={type==='number'?'any':undefined} maxLength={maxLength} defaultValue={value}/></label>;
  async function photo(key,file){
    if(!file)return;
    if(file.size>2*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type)){setFailed(true);setMessage('Choose a JPEG, PNG or WebP image under 2 MB.');return;}
    setReading(v=>v+1);
    try{const value=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=reject;reader.readAsDataURL(file);});setImages(v=>({...v,[key]:value}));setMessage('Photo ready to save.');setFailed(false);}
    catch{setFailed(true);setMessage('Could not read this photo.');}finally{setReading(v=>v-1);}
  }
  async function saveForm(form,finishReview=false){
    if(!form.reportValidity())return;
    setFailed(false);setMessage('');
    let patch;try{patch=bookingEditPatch(new FormData(form),original);if(Object.hasOwn(images,'referencePhoto'))patch.referencePhoto=images.referencePhoto;if(Object.hasOwn(images,'propertyPhoto'))patch.property={...patch.property,photo:images.propertyPhoto};}catch(error){setFailed(true);setMessage(error.message);return;}
    if(!Object.keys(patch).length&&!finishReview){setMessage('No changes to save.');return;}
    await save(patch,finishReview);
  }
  return <details className="booking-editor"><summary>{reviewQueue?'Review / edit request':'Edit job details'}</summary>
    {reviewQueue&&<p>Approve review when finished, with or without edits. The request leaves this queue and stays editable in Orders. Contractors do not need to wait for this review. Changes to accepted jobs still need the contractor’s approval.</p>}
    <p>{record.assigned?'Changes become a proposal. The contractor must approve them; existing details stay in effect meanwhile.':'Changes update this unaccepted request. One-time offers remain public; long-term requests remain admin-assigned.'}</p>
    {update&&<p role="status">Latest admin update: {update.status}{update.number?' · revision '+update.number:''}.</p>}
    <form onSubmit={event=>{event.preventDefault();saveForm(event.currentTarget);}}><fieldset disabled={busy||reading>0}>
      <div className="booking-editor__grid">
        <p><strong>Service</strong><br/>{original.serviceTitle??original.service}<br/><small>The booked service stays unchanged.</small></p>
        {field('scheduledDate','Service date',10,draft.scheduledDate?.slice(0,10)??'','date')}
        {field('contactName','Contact name',80)}{field('contactPhone','Phone',35,draft.contactPhone??'','tel')}
        <label>Project status<select name="projectStatus" defaultValue={draft.projectStatus??''}><option value="">Not provided</option>{['Ready to hire','Thinking, consultation first','Planning and budgeting','Just researching'].map(v=><option key={v}>{v}</option>)}</select></label>
        <label>Start timeframe<select name="startTimeframe" defaultValue={draft.startTimeframe??''}><option value="">Not provided</option>{['Within a week','Within a month','Within 3 months','Flexible'].map(v=><option key={v}>{v}</option>)}</select></label>
        {original.pricingMode==='customer_budget'?<label>Customer budget (CAD)<input name="budget" type="number" min="0.01" max="1000000" step="0.01" required defaultValue={(draft.estimatedBudgetCents/100).toFixed(2)}/></label>:<p>Historical calculated price stays unchanged. This editor does not change payment amounts.</p>}
        {['purpose','notes','additionalComments'].map(key=><label className="booking-editor__wide" key={key}>{({purpose:'Purpose',notes:'Instructions',additionalComments:'Additional comments'})[key]}<textarea name={key} maxLength={key==='purpose'?500:2000} rows={3} defaultValue={draft[key]??''}/></label>)}
      </div>
      <h4>Property snapshot for this job</h4><p>These edits do not change the customer’s saved property.</p>
      <div className="booking-editor__grid">
        {field('property.name','Property name',120,p.name??'')}{field('property.address','Address',250,p.address??'')}
        <label>Property type<select name="property.type" defaultValue={p.type??'House'}>{['House','Apartment','Commercial'].map(v=><option key={v}>{v}</option>)}</select></label>
        {field('property.size','Property size',50,p.size??'')}
        <label>Property instructions<textarea name="property.notes" maxLength={1000} rows={3} defaultValue={p.notes??''}/></label>
        <label>Driveway<select name="driveway" defaultValue={m.driveway??'medium'}>{['small','medium','large'].map(v=><option key={v}>{v}</option>)}</select></label>
        <label>Walkway<select name="walkway" defaultValue={m.walkway??'none'}>{['none','short','long'].map(v=><option key={v}>{v}</option>)}</select></label>
        {['frontYard','backyard'].map(key=><div key={key}><label className="booking-editor__check"><input type="checkbox" name={key} defaultChecked={m[key]===true}/>{key==='frontYard'?'Front yard':'Backyard'}</label>{field(key+'Size','Size / dimensions',50,m[key+'Size']??'')}</div>)}
        {field('latitude','Pin latitude',null,p.pin?.latitude??'','number')}{field('longitude','Pin longitude',null,p.pin?.longitude??'','number')}
        {['referencePhoto','propertyPhoto'].map(key=><div key={key}><label>{key==='referencePhoto'?'Reference photo':'Property photo'}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>photo(key,e.target.files?.[0])}/></label><button type="button" onClick={()=>setImages(v=>({...v,[key]:null}))}>Remove photo</button>{Object.hasOwn(images,key)&&<small>{images[key]?'New photo selected':'Photo will be removed'}</small>}</div>)}
      </div>
      <div className="booking-editor__actions"><button className={reviewQueue?'button-secondary':'button-primary'} type="submit">{busy?'Saving…':record.assigned?'Send changes for approval':'Save changes'}</button>
      {reviewQueue&&<button className="button-primary" type="button" onClick={event=>saveForm(event.currentTarget.form,true)}>{busy?'Saving…':'Approve review & move to Orders'}</button>}</div>
    </fieldset></form>
    {message&&<p role={failed?'alert':'status'}>{message}</p>}
  </details>;
}
