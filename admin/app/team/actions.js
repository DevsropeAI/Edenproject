'use server';

import {cookies} from 'next/headers';
import {revalidatePath} from 'next/cache';

import {sessionCookie,validSession} from '../../admin-auth';
import {adminRequest} from '../admin-api';

export async function saveTeamAction(body){
  const session=(await cookies()).get(sessionCookie)?.value;

  if(!validSession(session)){
    return {
      ok:false,
      message:'Admin sign-in required.'
    };
  }

  const allowed=new Set([
    'createMember',
    'updateMember',
    'saveProject',
    'saveTask',
    'createShare',
    'configurePermanentBoard',
    'revokeShare',
    'remindTask'
  ]);

  if(!body||typeof body!=='object'||!allowed.has(body.action)){
    return {
      ok:false,
      message:'Unsupported team workspace action.'
    };
  }

  try{
    const result=await adminRequest('/team',{
      method:'POST',
      body:JSON.stringify(body)
    });

    revalidatePath('/team');

    if(body.action==='configurePermanentBoard'){
      revalidatePath('/project-management');
    }

    return {
      ok:true,
      ...result
    };
  }catch(error){
    return {
      ok:false,
      message:error.message||'Could not save. Try again.'
    };
  }
}