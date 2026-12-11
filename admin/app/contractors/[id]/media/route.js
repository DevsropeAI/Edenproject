import {cookies} from 'next/headers';
import {sessionCookie,validSession} from '../../../../admin-auth';
import {adminRequest} from '../../../admin-api';

// Streams a stored showcase file (or the business logo) to the signed-in
// admin so <img>/<video> previews can load it directly.
// GET /contractors/<contractorId>/media?id=<mediaId|logo>
export async function GET(request,{params}){
  if(!validSession((await cookies()).get(sessionCookie)?.value)){
    return new Response('Admin sign-in required.',{status:401});
  }
  const {id:contractorId}=await params;
  const media=new URL(request.url).searchParams.get('id')??'';
  if(!/^[a-f0-9]{64}$/.test(contractorId)||
     !(media==='logo'||/^[a-f0-9-]{36}$/.test(media))){
    return new Response('Not found.',{status:404});
  }
  try{
    const result=await adminRequest(
      '/contractor-showcase/'+contractorId+(media==='logo'?'/logo':'/media/'+media)
    );
    return new Response(Buffer.from(result.data,'base64'),{
      headers:{
        'Content-Type':result.mimeType,
        'Cache-Control':'private, no-store',
        'X-Content-Type-Options':'nosniff'
      }
    });
  }catch{
    return new Response('Not found.',{status:404});
  }
}
