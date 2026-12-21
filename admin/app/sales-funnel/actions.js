'use server';

import {cookies} from 'next/headers';
import {revalidatePath} from 'next/cache';
import {redirect} from 'next/navigation';
import {sessionCookie,validSession} from '../../admin-auth';
import {adminRequest} from '../admin-api';

async function authorize(){
  if(!validSession((await cookies()).get(sessionCookie)?.value))redirect('/login');
}

export async function switchFunnel(form){
  await authorize();
  let error=false;
  try{
    await adminRequest('/sales-funnel',{method:'POST',body:JSON.stringify({action:'switch',enabled:form.get('enabled')==='true'})});
  }catch{error=true;}
  revalidatePath('/sales-funnel');
  redirect('/sales-funnel?result='+(error?'failed':'saved'));
}

export async function saveFunnelSettings(form){
  await authorize();
  let error=false;
  try{
    const {config}=await adminRequest('/sales-funnel');
    const custom=JSON.parse(String(form.get('content')||'{}'));
    const services=custom.services??config.services;
    for(const [id,service] of Object.entries(services)){
      const availability=form.get('availability:'+id);
      if(availability && availability!==config.services[id]?.availability)services[id]={...service,availability};
    }
    await adminRequest('/sales-funnel',{method:'POST',body:JSON.stringify({
      ...config,season:form.get('season'),phone:form.get('phone'),areas:form.get('areas'),banner:form.get('banner'),cta:form.get('cta'),
      seasons:custom.seasons,services
    })});
  }catch{error=true;}
  revalidatePath('/sales-funnel');
  redirect('/sales-funnel?result='+(error?'failed':'saved'));
}

export async function saveFunnelLead(id,form){
  await authorize();
  if(!/^[a-f0-9-]{36}$/.test(id))return;
  let error=false;
  try{
    await adminRequest('/sales-funnel/'+id,{method:'POST',body:JSON.stringify(Object.fromEntries(form))});
  }catch{error=true;}
  revalidatePath('/sales-funnel');
  redirect('/sales-funnel?result='+(error?'failed':'saved')+'#lead-'+id);
}
