import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';

import {
  sessionCookie,
  validSession
} from '../../../admin-auth';

import {adminRequest} from '../../admin-api';
import TeamTimeClock from './workspace';

export const dynamic='force-dynamic';

export default async function TeamTimeClockPage(){
  if(!validSession((await cookies()).get(sessionCookie)?.value)){
    redirect('/login');
  }

  let data;

  try{
    data=await adminRequest('/team-time-clock');
  }catch{
    return (
      <main style={{padding:30}}>
        <h1>Team Time Clock</h1>

        <p role="alert">
          Time tracking is unavailable.
          Verify that the reviewed database migration 016
          and updated backend are ready.
        </p>

        <a href="/team">Return to team workspace</a>
      </main>
    );
  }

  return <TeamTimeClock data={data}/>;
}