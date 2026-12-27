import {cookies} from 'next/headers';
import {sessionCookie,validSession} from '../../../../admin-auth';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(request,{params}){
  if(!validSession((await cookies()).get(sessionCookie)?.value))return Response.json({message:'Admin sign-in required.'},{status:401});
  const {id}=await params;
  if(!/^[a-f0-9-]{36}$/.test(id))return Response.json({message:'Backup not found.'},{status:404});
  if(!process.env.EDEN_ADMIN_KEY)return Response.json({message:'Admin API is not configured.'},{status:503});
  try{
    const response=await fetch((process.env.EDEN_API_URL||'http://127.0.0.1:3001/api')+'/admin/backups/'+id+'/download',{
      headers:{Authorization:'Bearer '+process.env.EDEN_ADMIN_KEY,...(request.headers.has('range')?{Range:request.headers.get('range')}:{})},cache:'no-store',signal:request.signal,
    });
    if(!response.ok){const data=await response.json().catch(()=>({message:'Backup download failed.'}));return Response.json(data,{status:response.status});}
    const headers={'Content-Type':response.headers.get('content-type')||'application/sql','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Accel-Buffering':'no'};
    for(const name of ['content-length','content-disposition','content-range','accept-ranges'])if(response.headers.has(name))headers[name]=response.headers.get(name);
    return new Response(response.body,{headers,status:response.status});
  }catch{return Response.json({message:'Backup download failed. Please try again.'},{status:503});}
}
