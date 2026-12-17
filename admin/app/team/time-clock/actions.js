'use server';

import {cookies} from 'next/headers';
import {revalidatePath} from 'next/cache';

import {
  sessionCookie,
  validSession
} from '../../../admin-auth';

import {adminRequest} from '../../admin-api';

export async function approveTeamTime(id){
  if(!validSession((await cookies()).get(sessionCookie)?.value)){
    return {
      ok:false,
      message:'Admin sign-in required.'
    };
  }

  if(typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id)){
    return {
      ok:false,
      message:'Invalid time entry.'
    };
  }

  try{
    await adminRequest(
      '/team-time-clock/'+id+'/approve',
      {
        method:'POST',
        body:JSON.stringify({})
      }
    );

    revalidatePath('/team/time-clock');

    return {ok:true};
  }catch(error){
    return {
      ok:false,
      message:error.message||'Could not approve time.'
    };
  }
}