'use server';

import {cookies} from 'next/headers';
import {revalidatePath} from 'next/cache';
import {sessionCookie,validSession} from '../../admin-auth';
import {adminRequest} from '../admin-api';

export async function saveResource(id,value){
  if(!validSession((await cookies()).get(sessionCookie)?.value))
    return {ok:false,message:'Admin sign-in required.'};
  if(id!==null&&(!Number.isSafeInteger(id)||id<1))
    return {ok:false,message:'Invalid resource.'};
  try{
    const result=await adminRequest('/contractor-resources'+(id?'/'+id:''),{
      method:'POST',
      body:JSON.stringify(value)
    });
    revalidatePath('/resources');
    return {ok:true,...result};
  }catch(error){
    return {ok:false,message:error.message||'Could not save resource.'};
  }
}

export async function deleteResource(id){
  if(!validSession((await cookies()).get(sessionCookie)?.value))
    return {ok:false,message:'Admin sign-in required.'};
  if(!Number.isSafeInteger(id)||id<1)
    return {ok:false,message:'Invalid resource.'};
  try{
    await adminRequest('/contractor-resources/'+id,{method:'DELETE'});
    revalidatePath('/resources');
    return {ok:true};
  }catch(error){
    return {ok:false,message:error.message||'Could not delete resource.'};
  }
}