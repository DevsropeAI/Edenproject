import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {sessionCookie,validSession} from '../../admin-auth';
import {adminRequest} from '../admin-api';
import BrandingManager from './manager';
export const dynamic='force-dynamic';
export default async function Page(){
  if(!validSession((await cookies()).get(sessionCookie)?.value))redirect('/login');
  let data,error;try{data=await adminRequest('/site-assets');}catch(e){error=e.message;}
  return <main><a href="/">← Admin</a><h1>Website logo & flyers</h1><p>Public website only. Customer and subcontractor app branding stays unchanged.</p>{error?<p role="alert">{error}</p>:<BrandingManager data={data}/>}</main>;
}
