import {cookies} from 'next/headers';
import {sessionCookie,validSession} from '../../../../admin-auth';
import {adminRequest} from '../../../admin-api';
import sharp from 'sharp';

// Streams a stored showcase file (or the business logo) to the signed-in
// admin so <img>/<video> previews can load it directly.
// GET /contractors/<contractorId>/media?id=<mediaId|logo>
export async function GET(request,{params}){
  if(!validSession((await cookies()).get(sessionCookie)?.value)){
    return new Response('Admin sign-in required.',{status:401});
  }
  const {id:contractorId}=await params;
  const query=new URL(request.url).searchParams;
  const media=query.get('id')??'';
  if(!/^[a-f0-9]{64}$/.test(contractorId)||
     !(media==='logo'||/^[a-f0-9-]{36}$/.test(media))){
    return new Response('Not found.',{status:404});
  }
  try{
    const result=await adminRequest(
      '/contractor-showcase/'+contractorId+(media==='logo'?'/logo':'/media/'+media)
    );
    const original=Buffer.from(result.data,'base64');
    let bytes=original;
    let mimeType=result.mimeType;
    let cacheControl='private, no-store';
    if(query.get('preview')==='1'&&['image/jpeg','image/png','image/webp'].includes(mimeType)){
      try{
        bytes=await sharp(original).rotate().resize(640,480,{fit:'inside',withoutEnlargement:true}).webp({quality:76}).toBuffer();
        mimeType='image/webp';
        if(media!=='logo')cacheControl='private, max-age=300';
      }catch(error){
        console.warn('Could not generate contractor photo preview.',error.message);
      }
    }
    return new Response(bytes,{
      headers:{
        'Content-Type':mimeType,
        'Cache-Control':cacheControl,
        'X-Content-Type-Options':'nosniff'
      }
    });
  }catch{
    return new Response('Not found.',{status:404});
  }
}
