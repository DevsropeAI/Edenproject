'use server';

import {cookies} from 'next/headers';
import {sessionCookie,validSession} from '../admin-auth';
import {adminRequest} from './admin-api';

export async function portfolioAction(
  contractorId,action,id=null,body={}
){
  if(!validSession((await cookies()).get(sessionCookie)?.value)){
    return {ok:false,message:'Admin sign-in required.'};
  }

  if(!/^[a-f0-9]{64}$/.test(contractorId)){
    return {ok:false,message:'Invalid contractor.'};
  }

  if(id!==null&&!/^[a-f0-9-]{36}$/.test(id)){
    return {ok:false,message:'Invalid portfolio identifier.'};
  }

  const base='/contractor-portfolio/'+contractorId;

  const routes={
    list:['GET',''],
    saveCategory:['POST','/categories'],
    saveProject:['POST','/projects'],
    deleteCategory:['DELETE','/categories'],
    listCredentials:['GET','/credentials'],
    saveCredential:['POST','/credentials'],
    deleteCredential:['DELETE','/credentials'],
    listMedia:['GET','/media'],
    uploadImage:['POST','/media'],
    readMedia:['GET','/media'],
    deleteMedia:['DELETE','/media'],
    saveVisibility:['POST','/visibility'],
    deleteProject:['DELETE','/projects']
  };

  if(!Object.hasOwn(routes,action)){
    return {ok:false,message:'Unknown action.'};
  }

  const [method,suffix]=routes[action];

  try{
    const result=await adminRequest(
      base+suffix+(id?'/'+id:''),
      {
        method,
        ...(method==='POST'
          ?{body:JSON.stringify(body)}
          :{})
      }
    );

    if(action==='list'&&result?.publicProfile){
      let publicUrl=null;

      const configured=
        process.env.QC_PUBLIC_WEBSITE_URL?.trim();

      if(configured){
        try{
          const site=new URL(configured);
          const slug=result.publicProfile.slug;

          if(
            (site.protocol==='https:'||
              (site.protocol==='http:'&&
                ['localhost','127.0.0.1'].includes(site.hostname)))&&
            !site.username&&!site.password&&
            /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
          ){
            publicUrl=new URL(
              '/'+encodeURIComponent(slug),
              site.origin
            ).href;
          }
        }catch{
          publicUrl=null;
        }
      }

      return {
        ok:true,
        data:{
          ...result,
          publicProfile:{
            ...result.publicProfile,
            publicUrl
          }
        }
      };
    }

    return {ok:true,data:result};

  }catch(error){
    return {
      ok:false,
      message:error.message||'Portfolio request failed.'
    };
  }
}