'use server';
import {cookies} from 'next/headers';
import {sessionCookie,validSession} from '../../admin-auth';
import {adminRequest} from '../admin-api';
export async function backupAction(create=false,mode='sql'){
  if(!validSession((await cookies()).get(sessionCookie)?.value))return {ok:false,message:'Admin sign-in required.'};
  try{return {ok:true,data:await adminRequest('/backups',create?{method:'POST',body:JSON.stringify({confirm:true,mode})}:undefined)};}
  catch(e){return {ok:false,message:e.message||'Backup request failed.'};}
}
