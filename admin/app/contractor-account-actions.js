'use server';

import {cookies} from 'next/headers';
import {revalidatePath} from 'next/cache';
import {sessionCookie,validSession} from '../admin-auth';
import {adminRequest} from './admin-api';

export async function updateContractorCredentials(contractorId,body){
  if(!validSession((await cookies()).get(sessionCookie)?.value)){
    return {ok:false,message:'Admin sign-in required.'};
  }

  if(typeof contractorId!=='string'||!/^[a-f0-9]{64}$/.test(contractorId)){
    return {ok:false,message:'Invalid contractor.'};
  }

  if(!body||typeof body.email!=='string'){
    return {ok:false,message:'Enter a valid email address.'};
  }

  const email=body.email.trim().toLowerCase();

  if(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){
    return {ok:false,message:'Enter a valid email address.'};
  }

  const password=body.password;

  if(password!==undefined&&(
    typeof password!=='string'||
    password.length<8||
    password.length>256
  )){
    return {ok:false,message:'Password must contain 8 to 256 characters.'};
  }

  try{
    const result=await adminRequest(
      '/contractors/'+contractorId+'/credentials',
      {
        method:'POST',
        signal:AbortSignal.timeout(30000),
        body:JSON.stringify({
          email,
          ...(password!==undefined?{password}:{})
        })
      }
    );

    revalidatePath('/contractors/'+contractorId);
    revalidatePath('/');

    return {ok:true,email:result.email};

  }catch(error){
    return {
      ok:false,
      message:error.message||'Could not update login credentials.'
    };
  }
}