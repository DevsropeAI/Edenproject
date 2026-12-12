'use server';
import {cookies} from 'next/headers';
import {revalidatePath} from 'next/cache';
import {sessionCookie,validSession} from '../admin-auth';
import {adminRequest} from './admin-api';

export async function saveOperation(id,body){
  if(!validSession((await cookies()).get(sessionCookie)?.value))return {ok:false,message:'Admin sign-in required.'};
  if(typeof id!=='string'||! /^[1-9]\d*$/.test(id))return {ok:false,message:'Invalid request.'};
  try{
    let result;
    if(body.action==='assign'){
      result=await adminRequest('/dispatch/'+id,{method:'POST',body:JSON.stringify({action:'assign',contractorId:body.contractorId,note:body.note})});
    }else{
      result=await adminRequest('/operations/'+id,{method:'POST',body:JSON.stringify(body)});
    }
    revalidatePath('/');revalidatePath('/operations');
    return {ok:true,message:body.action==='assign'?'Lead assigned. Assignment email: '+(result.emailStatus??'unavailable')+'.':body.action==='convert'?'Lead converted to a project.':'Task saved.'};
  }catch(error){return {ok:false,message:error.message||'Could not save. Refresh and try again.'};}
}
