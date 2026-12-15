import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {sessionCookie,validSession} from '../../admin-auth';
import {adminRequest} from '../admin-api';
import EmailManager from './email-manager';
export const dynamic='force-dynamic';
export default async function EmailPage(){
  if(!validSession((await cookies()).get(sessionCookie)?.value))redirect('/login');
  let data,contacts,error;
  try{[data,contacts]=await Promise.all([adminRequest('/email'),adminRequest('/email/contacts?status=active')]);}catch(e){error=e.message;}
  return <EmailManager initial={data} initialContacts={contacts} error={error}/>;
}
