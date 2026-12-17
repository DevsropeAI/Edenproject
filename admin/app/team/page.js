import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';

import {sessionCookie,validSession} from '../../admin-auth';
import {adminRequest} from '../admin-api';
import TeamWorkspace from './team-workspace';

export const dynamic='force-dynamic';

export default async function TeamPage(){
  if(!validSession((await cookies()).get(sessionCookie)?.value)){
    redirect('/login');
  }

  let data;
  let leads=[];

  try{
    data=await adminRequest('/team');

    const operations=await adminRequest('/operations').catch(()=>null);

    leads=(operations?.records??[]).map(record=>({
      id:String(record.id),
      title:record.title||record.projectName||
        record.serviceTitle||'Request #'+record.id
    }));
  }catch{
    return (
      <main style={{padding:32}}>
        <h1>Team workspace</h1>
        <p role="alert">
          Could not load the team workspace.
          Verify the backend and reviewed migration are ready.
        </p>
        <a href="/team">Retry</a>
        {' · '}
        <a href="/">Back to admin</a>
      </main>
    );
  }

  return <TeamWorkspace data={data} leads={leads}/>;
}