import {cookies} from 'next/headers';
import {sessionCookie,validSession} from '../../../admin-auth';
import {adminRequest} from '../../admin-api';

// Streams a project photo or category image (including drafts) to the
// signed-in admin. GET /website-projects/image?photo=<id> | ?category=<id>
export async function GET(request){
  if(!validSession((await cookies()).get(sessionCookie)?.value)){
    return new Response('Admin sign-in required.',{status:401});
  }
  const params=new URL(request.url).searchParams;
  const photo=params.get('photo');
  const category=params.get('category');
  const id=photo??category??'';
  if(!/^[a-f0-9-]{36}$/.test(id))return new Response('Not found.',{status:404});
  try{
    const result=await adminRequest('/website-projects/'+(photo?'photo/':'category-image/')+id);
    return new Response(Buffer.from(result.data,'base64'),{headers:{
      'Content-Type':result.mimeType,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'
    }});
  }catch{
    return new Response('Not found.',{status:404});
  }
}
