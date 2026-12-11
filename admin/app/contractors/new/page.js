import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {sessionCookie,validSession} from '../../../admin-auth';
import {adminRequest} from '../../admin-api';
import ContractorForm from './contractor-form';
import {publicSiteUrl} from '../../public-site';

export const dynamic='force-dynamic';
export default async function NewContractor() {
  if(!validSession((await cookies()).get(sessionCookie)?.value))redirect('/login');
  let options;
  try {options=await adminRequest('/contractor-registration-options');}
  catch {return <main><a href="/?section=Contractors">← Back to contractors</a><section className="records contractor-create"><h1>Add contractor</h1><p role="alert">Could not load the form. Check that the backend is running.</p><a href="/contractors/new">Try again</a></section></main>;}
  return <main><a href="/?section=Contractors">← Back to contractors</a><section className="records contractor-create">
    <h1>Add contractor</h1><p>Build the contractor’s profile. Step 1 creates the contractor account.</p>
    <ContractorForm services={options.services??[]} publicSiteUrl={publicSiteUrl()}/>
  </section></main>;
}
