import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {sessionCookie,validSession} from '../../admin-auth';
import {adminRequest} from '../admin-api';
import ResourceManager from './resource-manager';
import './resources.css';

export const dynamic='force-dynamic';

export default async function ResourcesPage({searchParams}){
  if(!validSession((await cookies()).get(sessionCookie)?.value))
    redirect('/login');

  const params=await searchParams;
  const kind=params?.kind==='training'?'training':'library';

  let items=[];
  try{
    const result=await adminRequest('/contractor-resources');
    items=result.items;
  }catch(error){
    return <main className="resource-manager">
      <a href="/">Back to dashboard</a>
      <p role="alert">{error.message||'Resources unavailable.'}</p>
      <a href={'/resources?kind='+kind}>Retry</a>
    </main>;
  }

  return <main className="resource-manager">
    <a href="/">Back to dashboard</a>
    <ResourceManager key={kind} kind={kind} items={items.filter(item=>item.kind===kind)}/>
  </main>;
}