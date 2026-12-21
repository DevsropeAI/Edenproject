import {cookies} from 'next/headers';
import {sessionCookie,validSession} from '../../../../admin-auth';
import {adminRequest} from '../../../admin-api';

export async function GET(_request,{params}){
  if(!validSession((await cookies()).get(sessionCookie)?.value))return new Response(null,{status:401});
  const {id}=await params;
  if(!/^[a-f0-9-]{36}$/.test(id))return new Response(null,{status:404});
  try{
    const image=await adminRequest('/sales-funnel/'+id+'/photo');
    if(!['image/webp','image/png','image/jpeg'].includes(image.type))return new Response(null,{status:404});
    return new Response(Buffer.from(image.photo,'base64'),{headers:{
      'Content-Type':image.type,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'
    }});
  }catch{return new Response(null,{status:404});}
}
