'use client';

import {useState} from 'react';
import {registerContractorProfile} from '../../onboarding-actions';
import {showcaseAction} from '../../showcase-actions';
import ShowcaseEditor,{showcaseSections} from '../[id]/showcase-editor';
import ServicePicker from '../[id]/service-picker';
import {Carousel,MediaField,commitMedia,encode} from '../[id]/showcase-media';
import ui from '../[id]/showcase.module.css';

// Add contractor: the 11 profile sections. Step 1 also collects the login
// details the account needs; saving it creates the contractor, and every
// later step saves straight to that contractor.
export default function ContractorForm({services,publicSiteUrl=''}){
  const [step,setStep]=useState(0);
  const [created,setCreated]=useState(null);
  const [busy,setBusy]=useState(false);
  const [childBusy,setChildBusy]=useState(false);
  const [error,setError]=useState('');
  const [message,setMessage]=useState('');
  const [show,setShow]=useState(false);
  const [form,setForm]=useState({
    email:'',password:'',phone:'',businessName:'',about:'',mainServiceIds:[]
  });
  const [logo,setLogo]=useState([]);
  const [covers,setCovers]=useState([]);
  const set=(key,value)=>setForm(previous=>({...previous,[key]:value}));
  const last=showcaseSections.length-1;

  function go(index){
    setError('');setMessage('');
    setStep(index);
    window.scrollTo({top:0,behavior:'smooth'});
  }

  async function createAccount(event){
    event.preventDefault();
    setError('');setMessage('');
    if(!form.mainServiceIds.length){setError('Choose at least one main service.');return;}
    if(!logo.length){setError('Add the business logo.');return;}
    if(!/^\+?[0-9][0-9 ()-]*$/.test(form.phone.trim())||!/^\d{7,15}$/.test(form.phone.replace(/\D/g,''))){
      setError('Enter a valid mobile number with 7 to 15 digits.');return;
    }
    setBusy(true);
    try{
      let id=created;
      if(!id){
        const [primary,...additional]=form.mainServiceIds;
        const result=await registerContractorProfile({
          role:'contractor',
          name:form.businessName.trim().slice(0,100),
          email:form.email,password:form.password,phone:form.phone,
          service:services.find(item=>item.id===primary)?.title,
          serviceIds:additional,
          area:'Service areas not set yet'
        });
        if(!result.ok)throw Error(result.message);
        id=result.id;
        setCreated(id);
      }
      const contractorId=id;
      const request=async(action,target=null,body={})=>{
        const result=await showcaseAction(contractorId,action,target,body);
        if(!result.ok)throw Error(result.message);
        return result.data;
      };
      setMessage('Saving profile information...');
      const data=await request('get');
      await request('profile',null,{
        ...data.profile,
        businessName:form.businessName,about:form.about,phone:form.phone,
        mainServiceIds:form.mainServiceIds
      });
      const newLogo=logo.find(item=>item.file);
      if(newLogo)await request('logo',null,{data:await encode(newLogo.file)});
      await commitMedia({
        request,ownerType:'cover_photo',ownerId:null,single:false,
        original:[],items:covers,onProgress:setMessage
      });
      setLogo(items=>items.map(item=>({...item,file:undefined})));
      go(1);
      setMessage('Contractor created. Continue with the projects.');
    }catch(failure){
      setError((created?'The account was created, but the profile was not fully saved: ':'')+
        (failure.message||'Could not create the contractor.'));
    }finally{
      setBusy(false);
    }
  }

  if(!services.length){
    return <p role="status">Add a service in the Services section first. Contractors choose their main services from that list.</p>;
  }

  const locked=busy||childBusy;

  return (
    <div className={ui.editor}>
      <ol className={ui.wizardSteps} aria-label="Contractor profile steps">
        {showcaseSections.map(([key,label],index)=>(
          <li key={key}>
            <button type="button" disabled={locked||(!created&&index!==0)}
              aria-current={step===index?'step':undefined}
              className={index<step?ui.done:undefined}
              onClick={()=>go(index)}>
              {index+1}. {label}
            </button>
          </li>
        ))}
      </ol>
      <div className={ui.progress} role="progressbar" aria-label="Progress"
        aria-valuemin={1} aria-valuemax={showcaseSections.length} aria-valuenow={step+1}>
        <span style={{width:((step+1)/showcaseSections.length*100)+'%'}}/>
      </div>

      {error&&<p role="alert" className={ui.error}>{error}</p>}
      {message&&<p role="status" className={ui.message}>{message}</p>}

      {!created&&step===0&&(
        <form onSubmit={createAccount} className={ui.panel}>
          <header className={ui.panelHeader}>
            <div><h2>Profile information</h2><p>How the business is introduced at the top of its profile.</p></div>
          </header>
          <Carousel items={covers} label="Cover photos"/>
          <fieldset className={ui.form} disabled={busy}>
            <label>Business / contractor name
              <input required maxLength={160} value={form.businessName} onChange={event=>set('businessName',event.target.value)}/>
            </label>
            <ServicePicker options={services} value={form.mainServiceIds} disabled={busy}
              onChange={ids=>set('mainServiceIds',ids)}/>
            <div className={ui.full}>
              <MediaField label="Business logo" single removable={false} items={logo}
                onChange={setLogo} disabled={busy} onError={setError}/>
            </div>
            <div className={ui.full}>
              <MediaField label="Cover photos" hint="Shown as a carousel. Use the arrows to set the order."
                items={covers} onChange={setCovers} disabled={busy} onError={setError}/>
            </div>
            <label className={ui.full}>About us / business description (optional)
              <textarea rows={6} maxLength={5000} value={form.about} onChange={event=>set('about',event.target.value)}/>
              <small className={ui.hint}>{form.about.length} / 5000</small>
            </label>
            <div className={ui.full}>
              <h3 className={ui.subheading}>Contractor login</h3>
              <small className={ui.hint}>The contractor signs in to Quality Copilot with these details.</small>
            </div>
            <label>Login email
              <input required type="email" autoComplete="off" maxLength={254} value={form.email} onChange={event=>set('email',event.target.value)}/>
            </label>
            <label>Mobile number
              <input required type="tel" maxLength={35} value={form.phone} onChange={event=>set('phone',event.target.value)}/>
            </label>
            <label>Password
              <input required minLength={8} maxLength={256} autoComplete="new-password" type={show?'text':'password'}
                value={form.password} onChange={event=>set('password',event.target.value)}/>
            </label>
            <div className={ui.actions} style={{alignSelf:'end'}}>
              <button type="button" className="button-secondary" onClick={()=>setShow(!show)}>{show?'Hide password':'Show password'}</button>
              <button type="button" className="button-secondary" onClick={()=>navigator.clipboard?.writeText(form.password).then(()=>setMessage('Password copied.'),()=>setError('Clipboard unavailable.'))}>Copy password</button>
            </div>
          </fieldset>
          <div className={ui.footer}>
            <span/>
            <button type="submit" className="button-primary" disabled={busy}>
              {busy?'Saving...':created?'Retry saving profile':'Create contractor & continue'}
            </button>
          </div>
        </form>
      )}

      {created&&<>
        <ShowcaseEditor key={step} contractorId={created} section={showcaseSections[step][0]} onBusyChange={setChildBusy} publicSiteUrl={publicSiteUrl}/>
        <p className={ui.hint}>Save each section before moving on — unsaved changes are not kept.</p>
        <div className={ui.footer}>
          <button type="button" className="button-secondary" disabled={locked||step===0} onClick={()=>go(step-1)}>Back</button>
          {step<last
            ?<button type="button" className="button-primary" disabled={locked} onClick={()=>go(step+1)}>Next: {showcaseSections[step+1][1]}</button>
            :<a className="button-primary" href={'/contractors/'+created}>Finish</a>}
        </div>
      </>}
    </div>
  );
}
