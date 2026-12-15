'use server';
import {cookies} from 'next/headers';
import {sessionCookie,validSession} from '../../admin-auth';
import {adminRequest} from '../admin-api';
export async function emailAction(method,target='',body){
  if(!validSession((await cookies()).get(sessionCookie)?.value))return {ok:false,message:'Admin sign-in required.'};
  if(!['GET','POST'].includes(method)||typeof target!=='string'||target.length>2000)return {ok:false,message:'Invalid email action.'};
  const path=target.split('?')[0];
  if(!['','/contacts','/contacts/import','/templates','/campaigns','/settings','/worker/resume'].includes(path)&&!/^\/campaigns\/[a-f0-9-]{36}$/.test(path))return {ok:false,message:'Unknown email action.'};
  try{return {ok:true,data:await adminRequest('/email'+target,{method,...(method==='POST'?{body:JSON.stringify(body??{})}:{})})};}
  catch(error){return {ok:false,message:error.message||'Email request failed.'};}
}
