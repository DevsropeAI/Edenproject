'use server';

import {cookies} from 'next/headers';
import {sessionCookie,validSession} from '../admin-auth';
import {adminRequest} from './admin-api';

const entityKinds=['projects','videos','credentials','ideabooks'];

// Admin bridge to /api/admin/contractor-showcase/<contractorId>.
export async function showcaseAction(contractorId,action,id=null,body={}){
  if(!validSession((await cookies()).get(sessionCookie)?.value)){
    return {ok:false,message:'Admin sign-in required.'};
  }
  if(!/^[a-f0-9]{64}$/.test(contractorId)){
    return {ok:false,message:'Invalid contractor.'};
  }
  if(id!==null&&!/^[a-f0-9-]{36}$/.test(id)){
    return {ok:false,message:'Invalid showcase identifier.'};
  }

  let method='POST';
  let suffix;
  if(action==='get'){method='GET';suffix='';}
  else if(['profile','publication','services','areas','reorder','logo'].includes(action))suffix='/'+action;
  else if(action==='uploadMedia')suffix='/media';
  else if(action==='deleteMedia'&&id){method='DELETE';suffix='/media';}
  else if(action.startsWith('save:')&&entityKinds.includes(action.slice(5)))suffix='/'+action.slice(5);
  else if(action.startsWith('delete:')&&entityKinds.includes(action.slice(7))&&id){
    method='DELETE';suffix='/'+action.slice(7);
  }else return {ok:false,message:'Unknown action.'};

  try{
    const data=await adminRequest(
      '/contractor-showcase/'+contractorId+suffix+(id?'/'+id:''),
      {method,...(method==='POST'?{body:JSON.stringify(body)}:{})}
    );
    return {ok:true,data};
  }catch(error){
    return {ok:false,message:error.message||'Showcase request failed.'};
  }
}
