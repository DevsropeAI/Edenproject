import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {sessionCookie,validSession} from '../../admin-auth';
import {adminRequest} from '../admin-api';
import BackupManager from './backup-manager';
export const dynamic='force-dynamic';
export default async function BackupPage(){
  if(!validSession((await cookies()).get(sessionCookie)?.value))redirect('/login');
  let initial,error;
  try{initial=await adminRequest('/backups');}catch(e){error=e.message;}
  return <BackupManager initial={initial} initialError={error}/>;
}
