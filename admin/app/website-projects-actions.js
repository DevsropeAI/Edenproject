'use server';

import {cookies} from 'next/headers';
import {sessionCookie,validSession} from '../admin-auth';
import {adminRequest} from './admin-api';

const id36=/^[a-f0-9-]{36}$/;

// Admin bridge to /api/admin/website-projects. `target` is the path below it,
// e.g. "/projects/<id>/photos". Only known shapes are forwarded.
const allowed=[
  /^$/,/^\/categories$/,/^\/categories\/reorder$/,/^\/categories\/[a-f0-9-]{36}$/,
  /^\/projects$/,/^\/projects\/reorder$/,/^\/projects\/[a-f0-9-]{36}$/,
  /^\/projects\/[a-f0-9-]{36}\/photos$/,/^\/projects\/[a-f0-9-]{36}\/photos\/reorder$/,
  /^\/projects\/[a-f0-9-]{36}\/photos\/[a-f0-9-]{36}$/
];

export async function websiteProjectsAction(method,target,body){
  if(!validSession((await cookies()).get(sessionCookie)?.value)){
    return {ok:false,message:'Admin sign-in required.'};
  }
  if(!['GET','POST','DELETE'].includes(method)||typeof target!=='string'||!allowed.some(rule=>rule.test(target))){
    return {ok:false,message:'Unknown request.'};
  }
  try{
    const data=await adminRequest('/website-projects'+target,
      {method,...(method==='POST'?{body:JSON.stringify(body??{})}:{})});
    return {ok:true,data};
  }catch(error){
    return {ok:false,message:error.message||'Request failed.'};
  }
}

