'use server';
import {cookies} from 'next/headers';
import {revalidatePath} from 'next/cache';
import {sessionCookie,validSession} from '../admin-auth';
import {adminRequest} from './admin-api';
async function authorized(){if(!validSession((await cookies()).get(sessionCookie)?.value))throw Error('Admin sign-in required.');}
export async function registerContractorProfile(body){
  await authorized();try{const result=await adminRequest('/contractors',{method:'POST',body:JSON.stringify(body)});revalidatePath('/');return {ok:true,...result};}catch(error){return {ok:false,message:error.message||'Could not create contractor.'};}
}
export async function deleteContractor(id){
  if(!validSession((await cookies()).get(sessionCookie)?.value))return {ok:false,message:'Admin sign-in required.'};
  if(typeof id!=='string'||!/^[a-f0-9]{64}$/.test(id))return {ok:false,message:'Invalid contractor.'};
  try{
    await adminRequest('/contractors/'+id,{method:'DELETE'});
    revalidatePath('/');
    revalidatePath('/contractors/'+id);
    return {ok:true};
  }catch(error){return {ok:false,message:error.message||'Could not delete the contractor.'};}
}
export async function searchContractorCities(query,country){
  await authorized();try{return {ok:true,items:await adminRequest('/contractor-city-search?'+new URLSearchParams({q:query,country,type:'city'}))};}catch(error){return {ok:false,message:error.message||'City search unavailable. Enter the city manually.'};}
}
export async function saveContractorSubservice(id,body){
  await authorized();try{await adminRequest('/contractor-subservices'+(id?'/'+id:''),{method:'POST',body:JSON.stringify(body)});revalidatePath('/contractor-subservices');return {ok:true};}catch(error){return {ok:false,message:error.message||'Could not save sub-service.'};}
}
export async function contractorAgreementAction(contractorId,agreementId,action){
  await authorized();if(!['draft','send','email'].includes(action))return {ok:false,message:'Unknown agreement action.'};
  const path=action==='draft'?'/contractor-onboarding/'+contractorId+'/draft':'/contractor-onboarding/agreements/'+agreementId+'/'+action;
  try{const result=await adminRequest(path,{method:'POST'});revalidatePath('/contractors/'+contractorId);return {ok:true,...result};}catch(error){return {ok:false,message:error.message||'Could not update agreement.'};}
}

export async function recordEmailAgreement(contractorId,agreementId,body){
 await authorized();try{const result=await adminRequest('/contractor-onboarding/agreements/'+agreementId+'/record-email-signature',{method:'POST',body:JSON.stringify(body)});revalidatePath('/contractors/'+contractorId);return {ok:true,...result};}catch(error){return {ok:false,message:error.message||'Could not record the signed return.'};}
}
