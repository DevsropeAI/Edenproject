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
    return {ok:true,version:result.version,message:body.action==='assign'?'Lead assigned. Assignment email: '+(result.emailStatus??'unavailable')+'.':body.action==='convert'?'Lead converted to a project.':body.action==='addNote'?'Note saved.':body.action==='addCallLog'?'Call log saved.':'Changes saved.'};
  }catch(error){return {ok:false,message:error.message||'Could not save. Refresh and try again.'};}
}

export async function checkContractorVisibility(contractorId,recordId){
  if(!validSession((await cookies()).get(sessionCookie)?.value))return {ok:false,message:'Admin sign-in required.'};
  if(typeof contractorId!=='string'||! /^[a-f0-9]{64}$/.test(contractorId))return {ok:false,message:'Choose a subcontractor.'};
  try{
    const workspace=await adminRequest('/contractors/'+contractorId+'/workspace');
    const record=workspace.records.find(r=>String(r.id)===String(recordId));
    return {ok:!!record,message:record?`${workspace.account.email}: this record is visible in ${record.stage==='project'?'Projects and the Converted tab':'Active leads'}. ${record.tasks.length} assigned tasks. Sign into this exact account in the app.`:`This record is not visible in ${workspace.account.email}'s workspace. Refresh and check its assignment.`};
  }catch(error){return {ok:false,message:error.message||'Could not verify visibility.'};}
}
