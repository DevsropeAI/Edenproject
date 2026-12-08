'use client';
import {useState} from 'react';
import {createContractor} from './actions';
import WorkPin from './work-pin';

export default function ContractorForm({services,mapKey,mapId}) {
  const [pin,setPin]=useState(null),[primary,setPrimary]=useState(''),[additional,setAdditional]=useState([]);
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[showPassword,setShowPassword]=useState(false);
  async function submit(event){
    event.preventDefault();setError('');
    if(!pin){setError('Choose the contractor’s work location on the map.');return;}
    const form=new FormData(event.currentTarget);
    const phone=String(form.get('phone')??'').trim();
    if(!/^\+?[0-9][0-9 ()-]*$/.test(phone)||!/^\d{7,15}$/.test(phone.replace(/\D/g,''))){setError('Enter a phone number with 7 to 15 digits.');return;}
    setBusy(true);
    try{const result=await createContractor({...Object.fromEntries(form),service:primary,serviceIds:additional,workPin:pin});if(result?.message)setError(result.message);}
    catch{setError('Could not create this account. Check the contractor list before retrying.');}
    finally{setBusy(false);}
  }
  if(!services.length)return <p role="status">Activate a service in the Services panel before creating a contractor.</p>;
  return <form onSubmit={submit} className="contractor-create__form"><fieldset disabled={busy}>
    <div className="booking-editor__grid">
      <label>Full name<input name="name" maxLength={100} autoComplete="name" required/></label>
      <label>Email<input name="email" type="email" maxLength={254} autoComplete="off" required/></label>
      <label>Phone number<input name="phone" type="tel" minLength={7} maxLength={35} autoComplete="tel" required/></label>
      <label>Password<input name="password" type={showPassword?'text':'password'} minLength={8} maxLength={256} autoComplete="new-password" required/><button type="button" onClick={()=>setShowPassword(v=>!v)}>{showPassword?'Hide password':'Show password'}</button></label>
    </div>
    <h2>Work location</h2><WorkPin mapKey={mapKey} mapId={mapId} value={pin} onChange={setPin}/>
    <label>Primary service<select value={primary} onChange={e=>{const title=e.target.value;setPrimary(title);setAdditional(ids=>ids.filter(id=>services.find(service=>service.id===id)?.title!==title));}} required><option value="">Choose a service</option>{services.map(service=><option key={service.id} value={service.title}>{service.title}</option>)}</select></label>
    <h2>Additional services <small>(optional)</small></h2>
    <div className="contractor-create__services">{services.filter(service=>service.title!==primary).map(service=><label key={service.id}><input type="checkbox" checked={additional.includes(service.id)} onChange={e=>setAdditional(ids=>e.target.checked?[...ids,service.id]:ids.filter(id=>id!==service.id))}/>{service.title}</label>)}</div>
    <p>Share these login credentials securely with the contractor. They can sign in immediately and upload their verification documents.</p>
    {error&&<p role="alert" className="admin-login__error">{error}</p>}
    <div className="booking-editor__actions"><button className="button-primary" type="submit" disabled={busy}>{busy?'Creating account…':'Create contractor account'}</button><a href="/?section=Contractors">Cancel</a></div>
  </fieldset></form>;
}
