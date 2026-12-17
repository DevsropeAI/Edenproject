'use server';

import {cookies} from 'next/headers';
import {revalidatePath} from 'next/cache';
import {sessionCookie,validSession} from '../../admin-auth';
import {adminRequest} from '../admin-api';

export async function updateApplicationStatus(form){
  if(!validSession((await cookies()).get(sessionCookie)?.value)){
    throw Error('Admin sign-in required.');
  }

  const id=form.get('id');
  const status=form.get('status');

  if(typeof id!=='string'||
     !['new','contacted','onboarded','closed'].includes(status)){
    throw Error('Invalid application status.');
  }

  await adminRequest('/subcontractor-applications',{
    method:'POST',
    body:JSON.stringify({id,status})
  });

  revalidatePath('/subcontractor-applications');
}