'use server';
import {cookies} from 'next/headers';
import {revalidatePath} from 'next/cache';
import {sessionCookie,validSession} from '../../admin-auth';
import {adminRequest} from '../admin-api';
export async function saveSiteAsset(id,body){
  if(!validSession((await cookies()).get(sessionCookie)?.value))return {ok:false,message:'Admin sign-in required.'};
  if(id!==null&&id!=='logo'&&!/^[a-f0-9-]{36}$/.test(id))return {ok:false,message:'Invalid asset.'};
  try{const asset=await adminRequest('/site-assets'+(id?'/'+id:''),{method:'POST',body:JSON.stringify(body)});revalidatePath('/branding');return {ok:true,asset};}catch(e){return {ok:false,message:e.message};}
}
