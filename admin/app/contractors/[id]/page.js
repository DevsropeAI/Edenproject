import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {sessionCookie,validSession} from '../../../admin-auth';
import {adminRequest} from '../../admin-api';
import AgreementControls from './agreement-controls';
import PortfolioEditor from './portfolio-editor';
export const dynamic='force-dynamic';
export default async function Page({params}){
 if(!validSession((await cookies()).get(sessionCookie)?.value))redirect('/login');
 const {id}=await params;if(!/^[a-f0-9]{64}$/.test(id))return <main>Contractor unavailable.</main>;
 try{const data=await adminRequest('/contractor-onboarding/'+id);return <main><a href="/?section=Contractors">Back to contractors</a><section className="records"><h1>{data.profile?.businessName??data.user.name}</h1><p>{data.user.email} - {data.user.phone}</p>{data.profile?<dl className="request-facts">{Object.entries(data.profile).map(([key,value])=><div key={key}><dt>{key.replace(/([A-Z])/g,' $1')}</dt><dd>{Array.isArray(value)?value.map(item=>typeof item==='object'?[item.city,item.state,item.country].filter(Boolean).join(', '):item).join('; '):String(value??'Not provided')}</dd></div>)}</dl>:<p>This existing contractor has no expanded business profile yet.</p>}<h2>Selected sub-services</h2><p>{data.subservices.map(item=>item.name).join(', ')||'None selected'}</p><h2>Documents</h2><p>{data.documents.join(', ')||'No optional documents uploaded'}</p>{data.profile&&<PortfolioEditor contractorId={id}/>}<h2>Draft agreements</h2><AgreementControls contractorId={id} agreements={data.agreements} hasProfile={Boolean(data.profile)}/></section></main>;}
 catch{return <main><h1>Contractor profile</h1><p>Could not load this profile. Check the backend connection and migration 009.</p></main>;}
}
