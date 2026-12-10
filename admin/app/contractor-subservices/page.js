import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {sessionCookie,validSession} from '../../admin-auth';
import {adminRequest} from '../admin-api';
import SubserviceManager from './subservice-manager';
export const dynamic='force-dynamic';
export default async function Page(){
 if(!validSession((await cookies()).get(sessionCookie)?.value))redirect('/login');
 try{const [data,rows]=await Promise.all([adminRequest('/dashboard'),adminRequest('/contractor-subservices')]);return <main><a href="/?section=Services">Back to services</a><section className="records"><h1>Contractor sub-services</h1><p>These specialities are used only for contractor registration and profiles. Customer service selection remains unchanged.</p><SubserviceManager services={data.Services} rows={rows}/></section></main>;}
 catch{return <main><h1>Contractor sub-services</h1><p>Could not load sub-services. Check migration 009 and the backend connection.</p></main>;}
}
