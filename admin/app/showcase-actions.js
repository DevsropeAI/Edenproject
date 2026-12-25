'use server';

import {cookies} from 'next/headers';
import {revalidatePath} from 'next/cache';
import {sessionCookie,validSession} from '../admin-auth';
import {adminRequest} from './admin-api';

const entityKinds=['projects','videos','credentials','awards','ideabooks','list-categories'];

export async function loadProfileInbox(kind,options={}){
  if(!validSession((await cookies()).get(sessionCookie)?.value)){
    return {ok:false,message:'Admin sign-in required.'};
  }

  if(!['messages','reviews'].includes(kind)){
    return {ok:false,message:'Invalid inbox.'};
  }

  try{
    const data=await adminRequest('/contractor-showcase/inbox',{
      method:'POST',
      body:JSON.stringify({...options,kind}),
      signal:AbortSignal.timeout(30000)
    });
    return {ok:true,data};
  }catch(error){
    return {ok:false,message:error.message||'Could not load inbox.'};
  }
}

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
  else if(action==='getSection'&&['profile','business','projects','videos','credentials','awards','ideabooks','list-categories','services','areas','reviews','summary'].includes(body.section)){
    method='GET';suffix='/sections/'+body.section;
  }
  else if(['profile','publication','services','areas','reorder','logo','slug'].includes(action))suffix='/'+action;
  else if(action==='uploadMedia')suffix='/media';
  else if(action==='uploadPart')suffix='/upload-part';
  else if(action==='deleteMedia'&&id){method='DELETE';suffix='/media';}
  else if(action==='getMessages'&&!id){method='GET';suffix='/messages';}
  else if(action==='markMessageRead'&&id)suffix='/messages';
  else if(action==='getReviewSubmissions'&&!id){method='GET';suffix='/review-submissions';}
  else if(action==='moderateReview'&&id)suffix='/review-submissions';
  else if(action==='replyToReview'&&id)suffix='/review-replies';
  else if(action==='saveReview'&&id)suffix='/reviews';
  else if(action==='deleteReview'&&id){method='DELETE';suffix='/reviews';}
  else if(action.startsWith('save:')&&entityKinds.includes(action.slice(5)))suffix='/'+action.slice(5);
  else if(action.startsWith('delete:')&&entityKinds.includes(action.slice(7))&&id){
    method='DELETE';suffix='/'+action.slice(7);
  }else return {ok:false,message:'Unknown action.'};

  try{
    const data=await adminRequest(
      '/contractor-showcase/'+contractorId+suffix+(id?'/'+id:''),
      {method,signal:AbortSignal.timeout(30000),...(method==='POST'?{body:JSON.stringify(body)}:{})}
    );
    if(method!=='GET'&&['profile','logo','publication','slug','replyToReview'].includes(action))revalidatePath('/contractors/'+contractorId);
    return {ok:true,data};
  }catch(error){
    if(error.name==='TimeoutError')return {ok:false,message:'The backend took too long to respond. Try again.'};
    return {ok:false,message:error.message||'Showcase request failed.'};
  }
}
