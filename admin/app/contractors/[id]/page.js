import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {sessionCookie,validSession} from '../../../admin-auth';
import {adminRequest} from '../../admin-api';
import AgreementControls from './agreement-controls';
import ShowcaseEditor from './showcase-editor';
import ui from './showcase.module.css';
import {publicSiteUrl} from '../../public-site';

export const dynamic='force-dynamic';

export default async function Page({params}){
  if(!validSession((await cookies()).get(sessionCookie)?.value))redirect('/login');
  const {id}=await params;
  if(!/^[a-f0-9]{64}$/.test(id))return <main>Contractor unavailable.</main>;

  let account;
  let showcase;
  try{
    [account,showcase]=await Promise.all([
      adminRequest('/contractor-onboarding/'+id),
      adminRequest('/contractor-showcase/'+id)
    ]);
  }catch(error){
    return <main><a href="/?section=Contractors">← Back to contractors</a><section className="records">
      <h1>Contractor profile</h1>
      <p role="alert">Could not load this contractor: {error.message||'check the backend connection'}. Migration 011 must be applied.</p>
    </section></main>;
  }

  const name=showcase.profile.businessName||account.user.name;
  const services=showcase.mainServices.selected
    .map(serviceId=>showcase.mainServices.options.find(item=>item.id===serviceId)?.title)
    .filter(Boolean).join(', ');

  return <main>
    <a href="/?section=Contractors">← Back to contractors</a>
    <section className="records">
      <div className={ui.hero}>
        {showcase.hasLogo
          ?<img src={'/contractors/'+id+'/media?id=logo'} alt={name+' logo'}/>
          :<div className={ui.heroMark} aria-hidden="true">{name.trim().slice(0,1).toUpperCase()}</div>}
        <div>
          <h1>{name}</h1>
          <p>{services||'No main services selected'}</p>
          <p>{account.user.email} · {account.user.phone}</p>
          {showcase.publicProfile&&(()=>{
            const link=(publicSiteUrl()||'')+'/'+showcase.publicProfile.slug;
            return <p>Public profile: {publicSiteUrl()
              ?<a href={link} target="_blank" rel="noopener noreferrer">{link}</a>
              :<code>{link}</code>} · {showcase.publicProfile.published?'Published':'Not published yet'}</p>;
          })()}
        </div>
      </div>
      <ShowcaseEditor contractorId={id} publicSiteUrl={publicSiteUrl()}/>
      {/* Agreements exist only for contractors registered through the previous form. */}
      {(account.profile||account.agreements.length>0)&&<>
        <h2>Draft agreements</h2>
        <AgreementControls contractorId={id} agreements={account.agreements} hasProfile={Boolean(account.profile)}/>
      </>}
    </section>
  </main>;
}
