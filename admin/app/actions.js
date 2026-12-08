'use server';

import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { sessionCookie, validSession } from '../admin-auth';
import { adminRequest } from './admin-api';
import {revalidatePath} from 'next/cache';

export async function loadLiveJourneys(){
  if(!validSession((await cookies()).get(sessionCookie)?.value))return {ok:false,message:'Admin sign-in required.'};
  try{return {ok:true,data:await adminRequest('/live-journeys')};}
  catch{return {ok:false,message:'Live journey alerts unavailable. Retrying…'};}
}

export async function loadContractorActivity(id){
  if(!validSession((await cookies()).get(sessionCookie)?.value))return {ok:false,message:'Admin sign-in required.'};
  if(typeof id!=='string'||! /^[a-f0-9]{64}$/.test(id))return {ok:false,message:'Invalid contractor.'};
  try{return {ok:true,data:await adminRequest('/contractors/'+id+'/activity')};}
  catch{return {ok:false,message:'Could not load contractor activity. Please retry.'};}
}

export async function updateStatus(section, search, formData) {
  if (!validSession((await cookies()).get(sessionCookie)?.value)) {
    throw new Error('Admin sign-in required.');
  }
  const { type, id, status, price } = Object.fromEntries(formData);
  const formats = {
    accounts: /^[a-f0-9]{64}$/, support: /^[a-f0-9]{64}$/, orders: /^\d+$/,
    services: /^[A-Za-z][A-Za-z0-9]{0,19}$/, verification: /^[a-f0-9]{64}$/,
    payments: /^[a-f0-9-]{36}$/,
  };
  if (!Object.hasOwn(formats, type) || typeof id !== 'string' || !formats[type].test(id)) {
    throw new Error('Invalid record.');
  }
  const priceCents = type === 'services' ? moneyCents(price) : undefined;
  const query = new URLSearchParams({ section, search });
  try {
    await adminRequest('/' + type + '/' + id, { method: 'POST', body: JSON.stringify({ status, priceCents,
      ...(type==='services'?serviceFields(formData):{}) }) });
    query.set('result', 'saved');
  } catch (error) {
    console.error(error);
    query.set('result', 'error');
  }
  redirect('/?' + query);
}

export async function loadDocument(id, kind) {
  if (!validSession((await cookies()).get(sessionCookie)?.value)) {
    throw new Error('Admin sign-in required.');
  }
  if (typeof id !== 'string' || !/^[a-f0-9]{64}$/.test(id) || !['identification', 'insurance'].includes(kind)) {
    throw new Error('Invalid document.');
  }
  return adminRequest('/verification/' + id + '/' + kind);
}


function moneyCents(value) {
  if(typeof value!=='string'||!/^\d{1,5}(?:\.\d{1,2})?$/.test(value))throw new Error('Enter a valid price.');
  const [whole,fraction='']=value.split('.');
  return Number(whole)*100+Number(fraction.padEnd(2,'0'));
}
function serviceFields(form) {
  return {title:form.get('title'), ...(form.has('categoryId') ? {categoryId:form.get('categoryId') ? Number(form.get('categoryId')) : null} : {})};
}
export async function saveServiceCategory(form) {
  if(!validSession((await cookies()).get(sessionCookie)?.value))throw new Error('Admin sign-in required.');
  const id = form.get('categoryId');
  if(id && !/^\d+$/.test(id))throw new Error('Invalid category.');
  const query = new URLSearchParams({section:'Services'});
  try {
    await adminRequest('/service-categories'+(id?'/'+id:''), {method:'POST',body:JSON.stringify({name:form.get('name')})});
    query.set('result','saved');
  } catch {query.set('result','error');}
  revalidatePath('/');
  redirect('/?'+query);
}
export async function createService(form) {
  if(!validSession((await cookies()).get(sessionCookie)?.value))throw new Error('Admin sign-in required.');
  const query=new URLSearchParams({section:'Services'});
  try {
    await adminRequest('/services',{method:'POST',body:JSON.stringify({...serviceFields(form),priceCents:moneyCents(form.get('price')),status:form.get('status')})});
    query.set('result','saved');
  } catch {query.set('result','error');}
  redirect('/?'+query);
}

export async function dispatchJob(id, section, search, formData) {
  if (!validSession((await cookies()).get(sessionCookie)?.value)) throw new Error('Admin sign-in required.');
  if (!/^\d+$/.test(id)) throw new Error('Invalid job.');
  const query=new URLSearchParams({section,search});
  try {
    const assigned=await adminRequest('/dispatch/'+id,{method:'POST',body:JSON.stringify({action:'assign',contractorId:formData.get('contractorId'),note:formData.get('note')})});
    query.set('email',assigned.emailStatus??'unavailable');
    revalidatePath('/');
    query.set('section','Orders');
    query.set('search','#'+id);
    query.set('result','saved');
  }catch {query.set('result','error');}
  redirect('/?'+query);
}

export async function updateBookingRequest(id,version,patch,completeReview=false,quotationNote=''){
  if(!validSession((await cookies()).get(sessionCookie)?.value))return {ok:false,message:'Admin sign-in required.'};
  if(typeof id!=='string'||!/^\d+$/.test(id)||!Number.isSafeInteger(version))return {ok:false,message:'Refresh the job and try again.'};
  try{
    const result=await adminRequest('/orders/'+id+'/update',{method:'POST',body:JSON.stringify({version,patch,quotationNote})});
    revalidatePath('/');
    return {ok:true,status:result.status,message:'Quotation sent to the customer dashboard. '+(result.emailStatus==='sent'?'Email sent.':result.emailStatus==='unavailable'?'Email unavailable: configure SMTP.':'Email failed. You can retry email delivery.')};
  }catch(error){return {ok:false,message:error.message||'Could not save. Refresh the job and try again.'};}
}
export async function loadQuotationNotifications(){
  if(!validSession((await cookies()).get(sessionCookie)?.value))return {ok:false};
  try{return {ok:true,data:await adminRequest('/quotation-notifications')};}catch{return {ok:false};}
}
export async function loadAdminNotifications(before){
  if(!validSession((await cookies()).get(sessionCookie)?.value))return {ok:false,message:'Admin sign-in required.'};
  if(before!=null&&(!Number.isInteger(before)||before<1))return {ok:false,message:'Invalid notification page.'};
  try{return {ok:true,data:await adminRequest('/notifications'+(before?'?before='+before:''))};}
  catch{return {ok:false,message:'Could not load notifications. Please retry.'};}
}
export async function readAdminNotifications(body){
  if(!validSession((await cookies()).get(sessionCookie)?.value))return {ok:false};
  try{await adminRequest('/notifications/read',{method:'POST',body:JSON.stringify(body)});return {ok:true};}
  catch{return {ok:false};}
}
export async function resendQuotation(id){
  if(!validSession((await cookies()).get(sessionCookie)?.value))return {ok:false,message:'Admin sign-in required.'};
  if(!/^\d+$/.test(String(id)))return {ok:false,message:'Invalid request.'};
  try{const result=await adminRequest('/orders/'+id+'/quotation-email',{method:'POST'});return {ok:result.emailStatus==='sent',message:result.emailStatus==='sent'?'Email sent.':result.emailStatus==='unavailable'?'Email is not configured. Set EDEN_SMTP_URL and EDEN_EMAIL_FROM on the backend. The customer can still review this quotation in their dashboard.':'Email delivery failed. Check the SMTP provider settings. The dashboard quotation is still available.'};}
  catch{return {ok:false,message:'Could not send quotation email.'};}
}
export async function resendAssignmentEmail(id){
  if(!validSession((await cookies()).get(sessionCookie)?.value))return {ok:false,message:'Admin sign-in required.'};
  if(!/^\d+$/.test(String(id)))return {ok:false,message:'Invalid request.'};
  try{const result=await adminRequest('/orders/'+id+'/assignment-email',{method:'POST'});revalidatePath('/');return {ok:result.emailStatus==='sent',message:result.emailStatus==='sent'?'Assignment email sent.':result.emailStatus==='superseded'?'This assignment is no longer awaiting acceptance.':'Assignment saved, but email delivery failed or is unavailable.'};}
  catch{return {ok:false,message:'Could not send the assignment email. Please retry.'};}
}
