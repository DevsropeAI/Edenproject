'use server';
import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {revalidatePath} from 'next/cache';
import {sessionCookie,validSession} from '../../../admin-auth';
import {adminRequest} from '../../admin-api';

export async function createContractor(body) {
  if(!validSession((await cookies()).get(sessionCookie)?.value))return {ok:false,message:'Admin sign-in required.'};
  try {
    await adminRequest('/contractors',{method:'POST',body:JSON.stringify({
      name:body.name,email:body.email,phone:body.phone,password:body.password,
      role:'contractor',service:body.service,serviceIds:body.serviceIds,workPin:body.workPin,
      area:'Pinned work location',
    })});
  } catch(error) {
    return {ok:false,message:error.message||'Could not create the contractor. Please try again.'};
  }
  revalidatePath('/');
  redirect('/?section=Contractors&result=saved');
}
