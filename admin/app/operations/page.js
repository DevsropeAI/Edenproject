import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {sessionCookie,validSession} from '../../admin-auth';
import {adminRequest} from '../admin-api';
import OperationsWorkspace from './workspace';

export const dynamic='force-dynamic';
export default async function OperationsPage({searchParams}){
  if(!validSession((await cookies()).get(sessionCookie)?.value))redirect('/login');
  const query=await searchParams;
  let data,contractors,services,error;
  try{
    const results=await Promise.all([adminRequest('/operations'),adminRequest('/dashboard')]);
    data=results[0];contractors=results[1].Contractors;services=results[1].Services??[];
  }catch{error='Could not load operations. Ensure the updated backend is deployed and running.';}
  if(error)return <main><h1>Leads & projects</h1><p role="alert">{error}</p><a href="/operations">Retry</a> · <a href="/">Back to admin</a></main>;
  return <OperationsWorkspace records={data.records} contractors={contractors} services={services} view={['leads','projects','tasks','schedule'].includes(query.view)?query.view:'leads'} selectedId={query.id??null} selectedTab={query.tab??null}/>;
}
