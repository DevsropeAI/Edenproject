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
  const priceCents = type === 'services' && price != null ? moneyCents(price) : undefined;
  const query = new URLSearchParams({ section, search });
  try {
    await adminRequest('/' + type + '/' + id, { method: 'POST', body: JSON.stringify({ status, priceCents,
      ...(type==='services'?await serviceFields(formData):{}) }) });
    query.set('result', 'saved');
  } catch (error) {
    console.error(error);
    query.set('result', 'error');
  }
  revalidatePath('/');
  redirect('/?' + query);
}

export async function loadDocument(id, kind) {
  if (!validSession((await cookies()).get(sessionCookie)?.value)) {
    throw new Error('Admin sign-in required.');
  }
  if (typeof id !== 'string' || !/^[a-f0-9]{64}$/.test(id) || !['identification', 'insurance', 'license', 'reference'].includes(kind)) {
    throw new Error('Invalid document.');
  }
  return adminRequest('/verification/' + id + '/' + kind);
}


function moneyCents(value) {
  if(typeof value!=='string'||!/^\d{1,5}(?:\.\d{1,2})?$/.test(value))throw new Error('Enter a valid price.');
  const [whole,fraction='']=value.split('.');
  return Number(whole)*100+Number(fraction.padEnd(2,'0'));
}
async function serviceFields(form) {
  const file=form.get('image');
  let imageUrl;
  if(file && file.size){
    if(file.size>2*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type))throw new Error('Choose a JPEG, PNG or WebP under 2 MB.');
    imageUrl=(await adminRequest('/service-images',{method:'POST',body:JSON.stringify({image:Buffer.from(await file.arrayBuffer()).toString('base64')})})).imageUrl;
  }

  return {title:form.get('title'),...(imageUrl?{imageUrl}:{}), ...(form.has('categoryId') ? {categoryId:form.get('categoryId') ? Number(form.get('categoryId')) : null} : {})};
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
export async function saveCatalogService(id, operation, form) {
  if(!validSession((await cookies()).get(sessionCookie)?.value))return {ok:false,message:'Admin sign-in required.'};
  if((id!==null&&(typeof id!=='string'||! /^[A-Za-z0-9_-]{1,20}$/.test(id)))||
    !['save','delete'].includes(operation)||(operation==='delete'&&!id))return {ok:false,message:'Invalid service.'};
  try {
    await adminRequest('/services'+(id?'/'+id:''),operation==='delete'?{method:'DELETE'}:
      {method:'POST',body:JSON.stringify({...await serviceFields(form),status:form.get('status'),iconKey:form.get('iconKey')??undefined})});
    revalidatePath('/');
    return {ok:true};
  } catch (error) {return {ok:false,message:error.message||'Could not save the service.'};}
}
export async function importServiceList(services){
  if(!validSession((await cookies()).get(sessionCookie)?.value))return {ok:false,message:'Admin sign-in required.'};
  try{
    const result=await adminRequest('/services/import',{method:'POST',body:JSON.stringify({services})});
    revalidatePath('/');
    return {ok:true,...result};
  }catch(error){return {ok:false,message:error.message};}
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
export async function loadAdminNotifications(before,category='all'){
  if(!validSession((await cookies()).get(sessionCookie)?.value))return {ok:false,message:'Admin sign-in required.'};
  if(before!=null&&(!Number.isInteger(before)||before<1))return {ok:false,message:'Invalid notification page.'};
  try{return {ok:true,data:await adminRequest('/notifications?category='+encodeURIComponent(category)+(before?'&before='+before:''))};}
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

export async function saveServiceQuestions(id,version,questions){
  if(!validSession((await cookies()).get(sessionCookie)?.value))return {ok:false,message:'Admin sign-in required.'};
  if(!/^[A-Za-z0-9]{1,20}$/.test(id))return {ok:false,message:'Invalid service.'};
  try{const result=await adminRequest('/services/'+id+'/questions',{method:'POST',body:JSON.stringify({version,questions})});revalidatePath('/services/'+id+'/questions');return {ok:true,...result};}
  catch(error){return {ok:false,message:error.message||'Could not save questions.'};}
}

export async function saveHomeContent(id,value){
  if(!validSession((await cookies()).get(sessionCookie)?.value))return {ok:false,message:'Admin sign-in required.'};
  if(id!=null&&(!Number.isSafeInteger(id)||id<1))return {ok:false,message:'Invalid content.'};
  try{const result=await adminRequest('/home-content'+(id?'/'+id:''),{method:'POST',body:JSON.stringify(value)});revalidatePath('/content');return {ok:true,...result};}
  catch(error){return {ok:false,message:error.message||'Could not save content.'};}
}
export async function searchHomeProjects(query='',page=0,ids=[]){
  if(!validSession((await cookies()).get(sessionCookie)?.value))return {ok:false,message:'Admin sign-in required.'};
  try{
    const params=new URLSearchParams({q:query,page:String(page),...(ids.length?{ids:ids.join(',')}:{})});
    return {ok:true,...await adminRequest('/home-content/project-catalog?'+params)};
  }catch(error){return {ok:false,message:error.message||'Could not search projects.'};}
}
export async function saveHomeProjectPosts(projects){
  if(!validSession((await cookies()).get(sessionCookie)?.value))return {ok:false,message:'Admin sign-in required.'};
  try{
    const result=await adminRequest('/home-content/project-posts',{method:'POST',body:JSON.stringify({projects})});
    revalidatePath('/content/ideas');return {ok:true,...result};
  }catch(error){return {ok:false,message:error.message||'Could not save project posts.'};}
}
export async function uploadHomePhoto(form){
  if(!validSession((await cookies()).get(sessionCookie)?.value))return {ok:false,message:'Admin sign-in required.'};
  try{
    const file=form.get('image');
    if(!file||file.size>2*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type))return {ok:false,message:'Choose a JPEG, PNG or WebP under 2 MB.'};
    const result=await adminRequest('/service-images',{method:'POST',body:JSON.stringify({image:Buffer.from(await file.arrayBuffer()).toString('base64')})});return {ok:true,url:result.imageUrl};
  }catch{return {ok:false,message:'Could not upload the picture. Please retry.'};}
}

export async function sendItemizedQuotation(id,version,lineItems,quotationNote){
  if(!validSession((await cookies()).get(sessionCookie)?.value))return {ok:false,message:'Admin sign-in required.'};
  if(!/^\d+$/.test(String(id)))return {ok:false,message:'Invalid request.'};
  try{const result=await adminRequest('/quotations/'+id,{method:'POST',body:JSON.stringify({version,lineItems,quotationNote})});revalidatePath('/');return {ok:true,...result};}
  catch(error){return {ok:false,message:error.message||'Could not send quotation.'};}
}
