import {Suspense} from 'react';
import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {sessionCookie,validSession} from '../../../admin-auth';
import {adminRequest} from '../../admin-api';
import AgreementControls from './agreement-controls';
import ShowcaseEditor from './showcase-editor';
import ui from './showcase.module.css';
import {publicSiteUrl} from '../../public-site';
import PublicProfileLink from '../public-profile-link';
import DeleteContractor from './delete-contractor';
import AccountSettings from './account-settings';

export const dynamic='force-dynamic';

async function ContractorAgreements({id}){
  let account;
  try{account=await adminRequest('/contractor-onboarding/'+id);}
  catch{return <p role="alert">Could not load draft agreements. Reload the page to try again.</p>;}
  if(!account.profile&&!account.agreements.length)return null;
  return <>
    <h2>Draft agreements</h2>
    <AgreementControls contractorId={id} agreements={account.agreements} hasProfile={Boolean(account.profile)}/>
  </>;
}

export default async function Page({params}){
  if(!validSession((await cookies()).get(sessionCookie)?.value))redirect('/login');
  const {id}=await params;
  if(!/^[a-f0-9]{64}$/.test(id))return <main>Contractor unavailable.</main>;

  let showcase;
  try{
    showcase=await adminRequest('/contractor-showcase/'+id+'/sections/profile');
  }catch(error){
    return <main><a href="/?section=Contractors">← Back to contractors</a><section className="records">
      <h1>Contractor profile</h1>
      <p role="alert">Could not load this contractor. {error.message||'Check the backend connection.'}</p>
      <a href={'/contractors/'+id}>Retry</a>
    </section></main>;
  }

  const name=showcase.profile.businessName||showcase.account.name;
  const services=showcase.mainServices.selected
    .map(serviceId=>showcase.mainServices.options.find(item=>item.id===serviceId)?.title)
    .filter(Boolean).join(', ');

  return <main>
    <a href="/?section=Contractors">← Back to contractors</a>
    <section className="records">
      <div className={ui.hero}>
        {showcase.hasLogo
          ?<img src={'/contractors/'+id+'/media?id=logo&preview=1'} alt={name+' logo'}/>
          :<div className={ui.heroMark} aria-hidden="true">{name.trim().slice(0,1).toUpperCase()}</div>}
        <div>
          <h1>{name}</h1>
          <p>{services||'No main services selected'}</p>
          <p>{showcase.account.email} · {showcase.account.phone}</p>
          {showcase.publicProfile&&<PublicProfileLink key={showcase.publicProfile.slug} slug={showcase.publicProfile.slug}
            published={showcase.publicProfile.published} baseUrl={publicSiteUrl()} contractorId={showcase.supportsSlugEditing?id:undefined}/>}
        </div>
      </div>
      <p><a className="button-secondary" href={'/contractors/'+id+'/materials'}>Materials &amp; orders</a></p>
      <AccountSettings
        contractorId={id}
        currentEmail={showcase.account.email}
      />
      <ShowcaseEditor contractorId={id} initialData={showcase} loadSections publicSiteUrl={publicSiteUrl()}/>
      <Suspense fallback={null}><ContractorAgreements id={id}/></Suspense>
      <DeleteContractor contractorId={id} name={name}/>
    </section>
  </main>;
}
