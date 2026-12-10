import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {sessionCookie,validSession} from '../../../admin-auth';
import {adminRequest} from '../../admin-api';
import {resolveAdminMapConfig} from '../../map-config.mjs';
import ContractorForm from './contractor-form';

export const dynamic='force-dynamic';
export default async function NewContractor() {
  if(!validSession((await cookies()).get(sessionCookie)?.value))redirect('/login');
  let options;
  try {options=await adminRequest('/contractor-registration-options');}
  catch {return <main><a href="/?section=Contractors">← Back to contractors</a><section className="records contractor-create"><h1>Add contractor</h1><p role="alert">Could not load the registration form. Check that the backend is running.</p><a href="/contractors/new">Try again</a></section></main>;}
  const maps=resolveAdminMapConfig(options.browserMapConfig,process.env);
  return <main><a href="/?section=Contractors">← Back to contractors</a><section className="records contractor-create">
    <h1>Add contractor</h1><p>Create an account the contractor can use to sign in to Quality Copilot.</p>
    <ContractorForm countries={options.countries??[]} subservices={options.subservices??[]} onboardingEnabled={options.onboardingEnabled} services={options.services} mapKey={maps.key} mapId={maps.mapId}/>
  </section></main>;
}
