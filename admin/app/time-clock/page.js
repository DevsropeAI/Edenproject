import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {sessionCookie,validSession} from '../../admin-auth';
import {adminRequest} from '../admin-api';
import TimeClockAdmin from './time-clock-admin';
export const dynamic='force-dynamic';
export default async function TimeClockPage({searchParams}){
  if(!validSession((await cookies()).get(sessionCookie)?.value))redirect('/login');
  const query=await searchParams;
  const params=new URLSearchParams();
  for(const key of ['contractor','from','to'])if(typeof query[key]==='string'&&query[key])params.set(key,query[key]);
  let data,error;
  try{data=await adminRequest('/time-clock?'+params);}catch(e){error=e.message;}
  return <TimeClockAdmin data={data} error={error} filters={Object.fromEntries(params)}/>;
}
