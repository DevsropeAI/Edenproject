'use client';

import {useRef,useState} from 'react';
import {registerContractorProfile} from '../../onboarding-actions';
import {showcaseAction} from '../../showcase-actions';
import ShowcaseEditor,{showcaseSections} from '../[id]/showcase-editor';
import ServicePicker from '../[id]/service-picker';
import {Carousel,CoverSettings,MediaField,commitMedia,mediaUrl,uploadShowcaseFile} from '../[id]/showcase-media';
import ui from '../[id]/showcase.module.css';

// Add contractor: the 11 profile sections. Step 1 also collects the login
// details the account needs; saving it creates the contractor, and every
// later step saves straight to that contractor.
export default function ContractorForm({services,publicSiteUrl=''}){
  const [step,setStep]=useState(0);
  const [created,setCreated]=useState(null);
  const [profileSaved,setProfileSaved]=useState(false);
  const inFlight=useRef(false);
  const registrationId=useRef(null);
  const [busy,setBusy]=useState(false);
  const [childBusy,setChildBusy]=useState(false);
  const [error,setError]=useState('');
  const [message,setMessage]=useState('');
  const [show,setShow]=useState(false);
  const [form,setForm]=useState({
    email:'',password:'',phone:'',businessName:'',about:'',mainServiceIds:[],setup:'projects'
  });
  const [logo,setLogo]=useState([]);
  const [covers,setCovers]=useState([]);
  const [coverMode,setCoverMode]=useState('photo');
  const set=(key,value)=>setForm(previous=>({...previous,[key]:value}));
  const last=showcaseSections.length-1;

  function go(index){
    setError('');setMessage('');
    setStep(index);
    window.scrollTo({top:0,behavior:'smooth'});
  }

  async function createAccount(event){
    event.preventDefault();
    if(inFlight.current)return;
    setError('');setMessage('');
    const supplierOnly=form.setup==='materials';
    if(!supplierOnly&&!form.mainServiceIds.length){setError('Choose at least one main service.');return;}
    if(!logo.length){setError('Add the business logo.');return;}
    if(!/^\+?[0-9][0-9 ()-]*$/.test(form.phone.trim())||!/^\d{7,15}$/.test(form.phone.replace(/\D/g,''))){
      setError('Enter a valid mobile number with 7 to 15 digits.');return;
    }
    inFlight.current=true;
    setBusy(true);
    let id=created;
    try{
      if(!id){
        const [primary,...additional]=form.mainServiceIds;
        registrationId.current??=Array.from(crypto.getRandomValues(new Uint8Array(32)),byte=>byte.toString(16).padStart(2,'0')).join('');
        const result=await registerContractorProfile({
          role:'contractor',
          registrationId:registrationId.current,
          name:form.businessName.trim().slice(0,100),
          email:form.email,password:form.password,phone:form.phone,
          service:services.find(item=>item.id===primary)?.title,
          serviceIds:supplierOnly?[]:additional,
          supplierOnly,
          area:'Service areas not set yet'
        });
        if(!result.ok)throw Error(result.message);
        id=result.id;
        setCreated(id);
        setForm(previous=>({...previous,password:''}));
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
        ...(supplierOnly?{businessCategory:'Materials supplier'}:{mainServiceIds:form.mainServiceIds})
      });
      const newLogo=logo.find(item=>item.file);
      if(newLogo){
        setMessage('Uploading logo…');
        try{await uploadShowcaseFile({request,item:newLogo,ownerType:'logo'});}
        catch(error){throw Error('Could not upload the business logo. '+error.message);}
        URL.revokeObjectURL(newLogo.url);
        setLogo([{key:'logo',id:'logo',kind:'image',url:mediaUrl(contractorId,'logo')}]);
      }
      await commitMedia({
        request,contractorId,ownerType:'cover_photo',ownerId:null,single:false,
        original:data.media.filter(item=>item.ownerType==='cover_photo').map(item=>item.id),
        items:covers,onProgress:setMessage
      });
      const latest=await request('get');
      await request('profile',null,{
        ...latest.profile,
        coverMode
      });
      const saved=await request('get');
      if(saved.profile.coverMode!==coverMode){
        throw Error('Could not verify the saved cover display type.');
      }
      if(covers.some(item=>!saved.media.some(media=>media.id===item.id))){
        throw Error('Could not verify the saved cover photos. Save again to retry.');
      }
      setProfileSaved(true);
      go(supplierOnly?showcaseSections.findIndex(([key])=>key==='business'):1);
      setMessage(supplierOnly?'Supplier created. Add materials or finish editing the business profile.':'Contractor created. Continue with the projects.');
    }catch(failure){
      setMessage('');
      setError((id?'The account was created. The profile save needs attention. ':'')+
        (failure.message||'Could not create the contractor.'));
    }finally{
      inFlight.current=false;
      setBusy(false);
    }
  }

  const locked=busy||childBusy;

  return (
    <div className={ui.editor}>
      <ol className={ui.wizardSteps} aria-label="Contractor profile steps">
        {showcaseSections.map(([key,label],index)=>(
          <li key={key}>
            <button type="button" disabled={locked||(!profileSaved&&index!==0)}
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

      {profileSaved&&message&&<p role="status" className={ui.message}>{message}</p>}

      {!profileSaved&&step===0&&(
        <form onSubmit={createAccount} className={ui.panel}>
          <header className={ui.panelHeader}>
            <div><h2>Profile information</h2><p>How the business is introduced at the top of its profile.</p></div>
          </header>
          <Carousel items={coverMode==='photo'?covers.slice(0,1):covers} label="Profile cover"/>
          <fieldset className={ui.form} disabled={busy}>
            <label>Business / contractor name
              <input required maxLength={160} value={form.businessName} onChange={event=>set('businessName',event.target.value)}/>
            </label>
            <label>Initial setup
              <select value={form.setup} disabled={Boolean(created)} onChange={event=>set('setup',event.target.value)}>
                <option value="projects">Projects only</option>
                <option value="materials">Materials only</option>
                <option value="both">Projects and materials</option>
              </select>
            </label>
            {form.setup!=='materials'&&(services.length
              ? <ServicePicker options={services} value={form.mainServiceIds} disabled={busy} onChange={ids=>set('mainServiceIds',ids)}/>
              : <p>Add a service in the Services section before creating a project portfolio.</p>)}
            <div className={ui.full}>
              <MediaField label="Business logo" single removable={false} items={logo}
                onChange={setLogo} disabled={busy} onError={setError}/>
            </div>
            <div className={ui.full}>
              <CoverSettings
                mode={coverMode}
                onModeChange={setCoverMode}
                items={covers}
                onChange={setCovers}
                disabled={busy}
                onError={setError}
              />
            </div>
            <label className={ui.full}>About us / business description (optional)
              <textarea rows={6} maxLength={5000} value={form.about} onChange={event=>set('about',event.target.value)}/>
              <small className={ui.hint}>{form.about.length} / 5000</small>
            </label>
            {!created&&<><div className={ui.full}>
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
            </>}
          </fieldset>
          {error&&<p role="alert" className={ui.error}>{error}</p>}
          {message&&<p role="status" className={ui.message}>{message}</p>}
          <div className={ui.footer}>
            {created?<a href={'/contractors/'+created}>Open contractor profile</a>:<span/>}
            <button type="submit" className="button-primary" disabled={busy}>
              {busy?'Saving...':created?'Retry saving profile':'Create contractor & continue'}
            </button>
          </div>
        </form>
      )}

      {profileSaved&&<>
        {form.setup!=='projects'&&<p><a className="button-secondary" href={'/contractors/'+created+'/materials'}>Add materials</a></p>}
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
