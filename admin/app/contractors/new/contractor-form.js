"use client";
import {useState} from 'react';
import PortfolioEditor from '../[id]/portfolio-editor';
import {registerContractorProfile,searchContractorCities,contractorAgreementAction} from '../../onboarding-actions';
import WorkPin from './work-pin';
import BusinessQuestionnaire,{questionnaireSteps,initialQuestionnaire} from './business-questionnaire';
import layout from './registration-layout.module.css';
const steps=[
  'Account setup',
  'Business profile',
  'Services & areas',
  'Sub-services',
  'Documents',
  'Review & agreement',
  'Projects & portfolio',
  'Profile appearance',
  'Credentials & awards'
];

const portfolioSections={
  6:'projects',
  7:'appearance',
  8:'credentials'
};
export default function ContractorForm({services,countries=[],subservices=[],onboardingEnabled,mapKey,mapId}){
 const [step,setStep]=useState(-4),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 const [direction,setDirection]=useState('forward');
  const [portfolioBusy,setPortfolioBusy]=useState(false);
  const [agreementDelivered,setAgreementDelivered]=useState(false);
 const [questionnaire,setQuestionnaire]=useState(initialQuestionnaire);
 const setQuestion=(key,value)=>setQuestionnaire(previous=>({...previous,[key]:value}));
 function navigateStep(delta){
   setDirection(delta<0?'back':'forward');
   setStep(previous=>previous+delta);
   window.scrollTo({top:0,behavior:'smooth'});
 }
 const [account,setAccount]=useState({name:'',email:'',phone:'',password:''}),[show,setShow]=useState(false),[primary,setPrimary]=useState(''),[additional,setAdditional]=useState([]),[pin,setPin]=useState(null),[subs,setSubs]=useState([]),[documents,setDocuments]=useState({});
 const [profile,setProfile]=useState({kind:'individual',businessName:'',website:'',industry:'',mainWork:'',people:'',currentProject:'',nextProject:'',professionalCategory:'',businessDescription:'',address:'',country:'',facebook:'',instagram:'',linkedin:'',otherSocial:'',areas:[]});
 const [country,setCountry]=useState(''),[query,setQuery]=useState(''),[results,setResults]=useState([]),[looking,setLooking]=useState(false),[searched,setSearched]=useState(false),[created,setCreated]=useState(null),[agreement,setAgreement]=useState(null),[confirm,setConfirm]=useState(false);
 const selected=services.filter(service=>service.title===primary||additional.includes(service.id));
 const set=(key,value)=>setProfile(previous=>({...previous,[key]:value}));
 async function copy(value){try{await navigator.clipboard.writeText(value);setMessage('Copied to clipboard.');}catch{setError('Clipboard unavailable. Select and copy the field manually.');}}
 async function upload(kind,file){if(!file)return;if(file.size>2*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type)){setError('Choose a JPEG, PNG or WebP image under 2 MB.');return;}const value=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=reject;reader.readAsDataURL(file);});setDocuments(previous=>({...previous,[kind]:value}));}
 async function search(){if(query.trim().length<3||!country){setError('Choose a country and enter at least 3 city characters.');return;}setLooking(true);setError('');setSearched(true);try{const result=await searchContractorCities(query,country);if(!result.ok)throw Error(result.message);setResults(result.items);}catch(error){setResults([]);setError(error.message);}finally{setLooking(false);}}
 function area(value){const code=value.countryCode??country;const city=value.city??query.trim();if(!city||!code)return;const entry={city,state:value.state??'',countryCode:code.toUpperCase(),country:countries.find(item=>item.code===code.toUpperCase())?.name??code};setProfile(previous=>({...previous,areas:previous.areas.some(item=>item.city.toLowerCase()===entry.city.toLowerCase()&&item.countryCode===entry.countryCode)?previous.areas:[...previous.areas,entry]}));setResults([]);setQuery('');setSearched(false);}
 async function submit(event){event.preventDefault();setError('');setMessage('');
  if(step===-4&&!profile.industry.trim()){setError('Choose or enter the main industry.');return;}
  if(step===-3&&!questionnaire.projectPurpose){setError('Choose a project purpose.');return;}
  if(step===-2&&(!questionnaire.annualRevenue||!questionnaire.employeeRange)){setError('Choose annual revenue and company size.');return;}
  if(step===-1&&(!questionnaire.nextProjectTiming||!questionnaire.currentTools.length)){setError('Choose the project timing and current tools.');return;}
  if(step===0&&(!/^\+?[0-9][0-9 ()-]*$/.test(account.phone.trim())||!/^\d{7,15}$/.test(account.phone.replace(/\D/g,'')))){setError('Enter a valid mobile number with 7 to 15 digits.');return;}
  if(step===0&&profile.kind==='company'&&(!Number.isInteger(Number(profile.people))||Number(profile.people)<1||Number(profile.people)>1000000)){setError('Enter a company size between 1 and 1,000,000.');return;}
  if(step===2&&(!pin||!profile.areas.length)){setError('Select a primary work pin and add at least one service city.');return;}
  if(!created&&(step===1||step===5)&&!documents.profile){
    setError('Upload the business logo or professional profile photo.');
    return;
  }
  if(step<5){navigateStep(1);return;}
  if(!confirm){setError('Review and confirm the draft notice.');return;}
  setBusy(true);try{
   let userId=created;
   if(!userId){const result=await registerContractorProfile({...account,role:'contractor',service:primary,serviceIds:additional,workPin:pin,area:profile.areas.map(item=>item.city).join(', ').slice(0,150),profile:{...profile,country:profile.areas[0]?.countryCode??'',professionalCategory:primary.trim().slice(0,120),questionnaire},subserviceIds:subs.filter(id=>subservices.some(item=>item.id===id&&selected.some(service=>service.id===item.service_id))),documents});if(!result.ok)throw Error(result.message);userId=result.id;setCreated(userId);}
   let agreementId=agreement;
   if(!agreementId){const draft=await contractorAgreementAction(userId,null,'draft');if(!draft.ok)throw Error(draft.message);agreementId=draft.id;setAgreement(agreementId);}
   const sent=await contractorAgreementAction(userId,agreementId,'send');if(!sent.ok)throw Error(sent.message);
   setAgreementDelivered(sent.emailStatus==='sent');
   setMessage(sent.emailStatus==='sent'?'Account created. Draft agreement is available on the contractor profile and was emailed.':'Account created. Draft agreement is available in the profile, but email was not delivered. Retry sending below.');
  }catch(error){setError(error.message||'Could not finish setup. The saved account will not be created twice.');}finally{setBusy(false);}
 }
 const field=(key,label,{required=false,type='text',maxLength=500}={})=><label key={key}>{label}<input value={profile[key]??''} onChange={event=>set(key,event.target.value)} required={required} type={type} maxLength={maxLength} min={type==='number'?1:undefined} max={type==='number'?1000000:undefined} step={type==='number'?1:undefined}/></label>;
 if(!onboardingEnabled)return <p role="status">Expanded contractor setup requires migration 009. Restart the backend after applying it.</p>;
 if(!services.length)return <p>Activate a main service before registering a contractor.</p>;
 return <div className={'onboarding-wizard'+(step>=0?' '+layout.wizard:'')}>
  {step>=0&&<div className="onboarding-steps" aria-label="Registration progress">{steps.map((title,index)=><span key={title} className={step===index?'current':index<step?'complete':''}>{created&&index>=5?(
    <button
      type="button"
      disabled={busy||portfolioBusy}
      aria-current={step===index?'step':undefined}
      style={{
        background:'transparent',
        border:0,
        padding:0,
        color:'inherit',
        font:'inherit',
        cursor:'pointer'
      }}
      onClick={()=>{
        setError('');
        setDirection(index<step?'back':'forward');
        setStep(index);
        window.scrollTo({top:0,behavior:'smooth'});
      }}>
      {index+5}. {title}
    </button>
  ):(
    <>{index+5}. {title}</>
  )}</span>)}</div>}
  <p className="request-eyebrow">Step {step+5} of {steps.length+questionnaireSteps.length}</p><h2>{step<0?questionnaireSteps[step+4]:steps[step]}</h2>
  {step>=0&&<div className={layout.progress} role="progressbar" aria-label="Overall registration progress" aria-valuemin={0} aria-valuemax={steps.length+questionnaireSteps.length} aria-valuenow={step+5}><span style={{width:((step+5)/(steps.length+questionnaireSteps.length)*100)+'%'}}/></div>}
  {error&&<p role="alert" className="admin-login__error">{error}</p>}{message&&<p role="status">{message}</p>}
  {created&&step===5&&<div className="onboarding-success"><h3>Contractor account saved</h3><p>{account.name} - {account.email}</p><button type="button" onClick={()=>copy(account.email)}>Copy email</button><button type="button" onClick={()=>copy(account.password)}>Copy password</button><a className="button-primary" href={'/contractors/'+created}>Open business profile & agreements</a></div>}
  {step<=5&&<form onSubmit={submit}><fieldset disabled={busy||Boolean(created)} className="onboarding-fieldset">
   {step<0&&<BusinessQuestionnaire index={step+4} direction={direction} profile={profile} questionnaire={questionnaire} onIndustry={value=>set('industry',value)} onChange={setQuestion}/>}
   {step>=0&&<div key={step} className={direction==='back'?layout.backward:layout.forward}>
   {step===0&&<>
    <p className={layout.intro}>Set up the contractor's login credentials and business information.</p>
    <section className={layout.section}>
    <h3>Account credentials</h3>
    <p className={layout.sectionDescription}>These details will be used to access Quality Copilot.</p>
    <div className="onboarding-grid">
    <label>Account contact name<input required maxLength={100} value={account.name} onChange={event=>setAccount({...account,name:event.target.value})}/></label>
    <label>Email<input required type="email" autoComplete="off" maxLength={254} value={account.email} onChange={event=>setAccount({...account,email:event.target.value})}/><button type="button" onClick={()=>copy(account.email)}>Copy email</button></label>
    <label>Mobile number<input required type="tel" maxLength={35} value={account.phone} onChange={event=>setAccount({...account,phone:event.target.value})}/></label>
    <label>Password<input required minLength={8} maxLength={256} autoComplete="new-password" type={show?'text':'password'} value={account.password} onChange={event=>setAccount({...account,password:event.target.value})}/><span><button type="button" onClick={()=>setShow(!show)}>{show?'Hide':'Show'}</button><button type="button" onClick={()=>copy(account.password)}>Copy password</button></span></label>
    </div></section>
    <section className={layout.section}>
    <h3>Business information</h3>
    <p className={layout.sectionDescription}>Provide the contractor's professional and operational details.</p>
    <div className="onboarding-grid">
    <label>Best description<select value={profile.kind} onChange={event=>set('kind',event.target.value)}><option value="individual">Individual professional</option><option value="company">Company / contractor business</option></select></label>
    {field('businessName','Business / professional name',{required:true,maxLength:160})}{field('website','Website (optional)',{type:'url'})}

    {field('mainWork',profile.kind==='company'?'Main work in this industry':'Main work (optional)',{required:profile.kind==='company',maxLength:2000})}
    {profile.kind==='company'&&field('people','Exact number of people',{required:true,type:'number'})}
    </div></section>
    <section className={layout.section}>
    <h3>Project information</h3>
    <p className={layout.sectionDescription}>Add details about current and upcoming work, if available.</p>
    <div className="onboarding-grid">
    {field('currentProject','Current project (optional)',{maxLength:1000})}{field('nextProject','Next project (optional)',{maxLength:1000})}
    </div></section></>}
   {step===1&&<>
    <p className={layout.intro}>Build a professional business profile for the contractor.</p>
    <div className={layout.businessHeader}>
     {documents.profile?<img className={layout.avatar} alt="Business logo" src={'data:image/jpeg;base64,'+documents.profile}/>:<div className={layout.avatar} aria-hidden="true"><strong>{profile.businessName.trim().slice(0,2).toUpperCase()}</strong></div>}
     <div><h3>{profile.businessName}</h3><p>{profile.industry}</p><p>{account.phone} · {profile.website||'No website'}</p></div>
    </div>
    <section className={layout.section}>
     <h3>Business identity</h3>
     <p className={layout.sectionDescription}>Add a logo and describe the contractor’s business.</p>
     <div className="onboarding-grid">
      <label className={layout.full}>Logo / profile photo (required)<input type="file" accept="image/jpeg,image/png,image/webp" onChange={event=>upload('profile',event.target.files[0]).catch(()=>setError('Could not read image.'))}/><small>JPEG, PNG or WebP. Maximum 2 MB.</small></label>
      <label className={layout.full}>Business description<textarea required maxLength={3000} rows={5} value={profile.businessDescription} onChange={event=>set('businessDescription',event.target.value)}/><small>{profile.businessDescription.length} / 3000 characters</small></label>
     </div>
    </section>
    <section className={layout.section}>
     <h3>Business location</h3>
     <p className={layout.sectionDescription}>Enter the contractor’s business or contact address.</p>
     <div className="onboarding-grid">
    {field('address','Business address',{required:true})}
    
     </div>
    </section>
    <section className={layout.section}>
     <h3>Online presence</h3>
     <p className={layout.sectionDescription}>Add available social media links. These are optional.</p>
     <div className="onboarding-grid">
    {['facebook','instagram','linkedin','otherSocial'].map(key=>field(key,key==='otherSocial'?'Other social URL (optional)':key+' URL (optional)',{type:'url'}))}
     </div>
    </section>
   </>}
   {step===2&&<>
    <p className={layout.intro}>Choose the services offered by the contractor and define their service coverage.</p>
    <section className={layout.section}>
    <h3>Main service</h3>
    <p className={layout.sectionDescription}>Select the contractor's primary service.</p>
    <div className="onboarding-grid"><label className={layout.full}>Primary service<select required value={primary} onChange={event=>{setPrimary(event.target.value);setAdditional(ids=>ids.filter(id=>services.find(service=>service.id===id)?.title!==event.target.value));}}><option value="">Choose main service</option>{services.map(service=><option key={service.id} value={service.title}>{service.title}</option>)}</select></label></div>
    <h3>Additional main services</h3><div className="onboarding-choices">{services.filter(service=>service.title!==primary).map(service=><label key={service.id}><input type="checkbox" checked={additional.includes(service.id)} onChange={event=>setAdditional(ids=>event.target.checked?[...ids,service.id]:ids.filter(id=>id!==service.id))}/>{service.title}</label>)}</div>
    </section>
    <section className={layout.section}>
    <h3>Service areas</h3>
    <p className={layout.sectionDescription}>Add the cities where the contractor provides services.</p>
    <div className="onboarding-grid"><label>Country<select value={country} onChange={event=>{setCountry(event.target.value);setResults([]);}}><option value="">Select country</option>{countries.map(item=><option key={item.code} value={item.code}>{item.name}</option>)}</select></label><label>Search city<input value={query} maxLength={150} onChange={event=>{setQuery(event.target.value);setResults([]);setSearched(false);}} onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();search();}}}/></label></div>
    <div className="onboarding-actions"><button type="button" className="button-primary" disabled={looking} onClick={search}>{looking?'Searching...':'Search cities'}</button><button type="button" disabled={!country||query.trim().length<2} onClick={()=>area({})}>Add typed city</button></div>
    {results.length>0&&<label>Choose city<select value="" onChange={event=>area(results[Number(event.target.value)])}><option value="">Select a result</option>{results.map((item,index)=><option key={index} value={index}>{item.label}</option>)}</select></label>}{searched&&!looking&&!results.length&&<p>No results selected. Manual city entry is available.</p>}
    {profile.areas.length>0&&<p>{profile.areas.length} service area(s) selected</p>}
    <ul className={layout.cityList}>{profile.areas.map((item,index)=><li key={index}>{item.city}, {item.state} {item.country}<button type="button" onClick={()=>set('areas',profile.areas.filter((_,i)=>i!==index))}>Remove</button></li>)}</ul>
    </section>
    <section className={layout.section}>
     <h3>Primary work location</h3>
     <p className={layout.sectionDescription}>Set the contractor’s primary work pin using the existing map.</p>
     <div className={layout.mapCard}><WorkPin mapKey={mapKey} mapId={mapId} value={pin} onChange={setPin}/></div>
    </section>
   </>}
   {step===3&&<>
    <p className={layout.intro}>Specify the contractor's specialist skills within the selected main services. This step is optional.</p>
    {selected.map(service=><section key={service.id} className="onboarding-subgroup">
     <h3>{service.title}</h3>
     <p className={layout.sectionDescription}>{subservices.filter(item=>item.service_id===service.id&&subs.includes(item.id)).length} selected</p>
     {subservices.filter(item=>item.service_id===service.id).length?<div className="onboarding-choices">{subservices.filter(item=>item.service_id===service.id).map(item=><label key={item.id}><input type="checkbox" checked={subs.includes(item.id)} onChange={event=>setSubs(ids=>event.target.checked?[...ids,item.id]:ids.filter(id=>id!==item.id))}/>{item.name}</label>)}</div>:<p>No sub-services defined. Add them from the separate admin Sub-services panel; this step is optional.</p>}
    </section>)}
    <a className="button-secondary" href="/contractor-subservices" target="_blank" rel="noreferrer">Manage contractor-only sub-services</a>
   </>}
   {step===4&&<>
    <p className={layout.intro}>Upload available contractor documents. All uploads are optional during registration and can be supplied later from the contractor dashboard.</p>
    <div className={layout.documents}>
     {[
      ['identification','Identification','Government-issued identification'],
      ['insurance','Insurance','Contractor insurance documentation'],
      ['license','Licence / badge','Professional licence or trade badge'],
      ['reference','Reference / previous work','Example of previous completed work']
     ].map(([kind,label,description])=>(
      <label className={layout.documentCard} key={kind} data-ready={Boolean(documents[kind])}>
       <span className={layout.documentIcon} aria-hidden="true">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
         <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/>
         <path d="M14 2v6h6M8 13h8M8 17h6"/>
        </svg>
       </span>
       <strong>{label}</strong>
       <small className={layout.documentStatus}>{description}</small>
       {documents[kind]&&<img className={layout.documentPreview} alt={label+' preview'} src={'data:image/jpeg;base64,'+documents[kind]}/>}
       <input type="file" accept="image/jpeg,image/png,image/webp" onChange={event=>upload(kind,event.target.files[0]).catch(()=>setError('Could not read document.'))}/>
       <small>JPEG, PNG or WebP · Under 2 MB</small>
       {documents[kind]?<span className={layout.ready}>✓ Ready to save</span>:<span className={layout.documentStatus}>Optional · Not uploaded</span>}
      </label>
     ))}
    </div>
   </>}
   {step===5&&<>
    <p className={layout.intro}>Review the contractor's information before creating their account and issuing the draft agreement.</p>
    <div className={layout.businessHeader}>
     {documents.profile?<img className={layout.avatar} alt="Business logo" src={'data:image/jpeg;base64,'+documents.profile}/>:<div className={layout.avatar} aria-hidden="true"><strong>{profile.businessName.trim().slice(0,2).toUpperCase()}</strong></div>}
     <div><h3>{profile.businessName}</h3><p>{profile.industry}</p><p>{profile.kind==='company'?'Company / contractor business':'Individual professional'}</p></div>
    </div>
    <div className={layout.reviewGrid}>
     <section className={layout.reviewCard}>
      <h3>Account details</h3>
      <small>Contact name</small><p>{account.name}</p>
      <small>Email</small><p>{account.email}</p>
      <small>Mobile number</small><p>{account.phone}</p>
     </section>
     <section className={layout.reviewCard}>
      <h3>Business profile</h3>
      <small>Business description</small><p>{profile.businessDescription}</p>
      <small>Address</small><p>{profile.address}</p>
     </section>
     <section className={layout.reviewCard}>
      <h3>Services & specialities</h3>
      <small>Primary service</small><p>{primary}</p>
      <small>Additional services</small><p>{selected.filter(service=>service.title!==primary).map(service=>service.title).join(', ')||'None selected'}</p>
      <small>Sub-services</small><p>{subservices.filter(item=>subs.includes(item.id)&&selected.some(service=>service.id===item.service_id)).map(item=>item.name).join(', ')||'None selected'}</p>
     </section>
     <section className={layout.reviewCard}>
      <h3>Service coverage</h3>
      <ul>{profile.areas.map((item,index)=><li key={index}>{item.city}, {item.country}</li>)}</ul>
      <p>{pin?'Primary work location selected':'No work location selected'}</p>
     </section>
     <section className={layout.reviewCard}>
      <h3>Business questionnaire</h3>
      <small>Project purpose</small><p>{questionnaire.projectPurpose}</p>
      <small>Annual revenue</small><p>{questionnaire.annualRevenue}</p>
      <small>Company size</small><p>{questionnaire.employeeRange}</p>
      <small>Next project</small><p>{questionnaire.nextProjectTiming}</p>
      <small>Current tools</small><p>{questionnaire.currentTools.join(', ')}</p>
     </section>
     <section className={layout.reviewCard}>
      <h3>Documents</h3>
      {[['identification','Identification'],['insurance','Insurance'],['license','Licence / badge'],['reference','Reference / previous work']].map(([kind,label])=><p key={kind}>{label} — <span className={documents[kind]?layout.ready:layout.documentStatus}>{documents[kind]?'Ready to save':'Not uploaded'}</span></p>)}
     </section>
    </div>
    <div className="onboarding-draft">
     <h3>Draft agreement</h3>
     <p>A 12-month draft with a proposed no-ordinary-cancellation term will be created from this profile. Unspecified commercial terms remain unfilled. The email and document will be clearly labelled DRAFT.</p>
     <p>Passwords and bank information are never included in the agreement.</p>
    </div>
    <label className="onboarding-consent"><input type="checkbox" checked={confirm} onChange={event=>setConfirm(event.target.checked)}/>I reviewed this registration and understand that the agreement is a draft for review.</label>
   </>}
   </div>}
  </fieldset><div className={step>=0?layout.footer:'onboarding-actions'}>{step>-4&&!created&&<button type="button" className="button-secondary" disabled={busy} onClick={()=>{setError('');navigateStep(-1);}}>Back</button>}{(!created||!agreementDelivered)&&(
    <button
      className="button-primary"
      type="submit"
      disabled={busy}>
      {busy
        ?'Saving...'
        :created
          ?'Retry sending draft agreement'
          :step===5
            ?'Create account & send draft agreement'
            :step===-1
              ?'Continue to account setup'
              :'Next'}
    </button>
  )}

  {created&&(
    <button
      type="button"
      className="button-primary"
      disabled={busy}
      onClick={()=>navigateStep(1)}>
      Continue to projects
    </button>
  )}
  </div></form>}

  {created&&step>=6&&(
    <div
      key={step}
      className={direction==='back'
        ?layout.backward
        :layout.forward}>

      <PortfolioEditor
        contractorId={created}
        section={portfolioSections[step]}
        onBusyChange={setPortfolioBusy}
      />

      <p className={layout.sectionDescription}>
        Optional step. Save your changes before continuing.
      </p>

      <div className={layout.footer}>
        <button
          type="button"
          className="button-secondary"
          disabled={portfolioBusy}
          onClick={()=>navigateStep(-1)}>
          Back
        </button>

        {step<8?(
          <button
            type="button"
            className="button-primary"
            disabled={portfolioBusy}
            onClick={()=>navigateStep(1)}>
            Next
          </button>
        ):(
          <button
            type="button"
            className="button-primary"
            disabled={portfolioBusy}
            onClick={()=>{
              window.location.href='/contractors/'+created;
            }}>
            Finish registration
          </button>
        )}
      </div>
    </div>
  )}
 </div>;
}
