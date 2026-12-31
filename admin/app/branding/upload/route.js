import {cookies} from 'next/headers';
import sharp from 'sharp';
import {sessionCookie,validSession} from '../../../admin-auth';
import {adminRequest} from '../../admin-api';
export const runtime='nodejs';
export async function POST(request){
  if(!validSession((await cookies()).get(sessionCookie)?.value))return Response.json({message:'Session expired. Sign in again.'},{status:401});
  const origin=request.headers.get('origin');
  if(!origin||new URL(origin).host!==request.headers.get('host'))return Response.json({message:'Invalid upload origin.'},{status:403});
  try{
    if(Number(request.headers.get('content-length'))>14_500_000)return Response.json({message:'File is too large.'},{status:413});
    const body=await request.json();
    if(!body||typeof body.data!=='string'||body.data.length>14_000_000)return Response.json({message:'Invalid file.'},{status:400});
    if(body.data){
      const input=Buffer.from(body.data,'base64');
      if(input.subarray(0,5).toString()!=='%PDF-'){
        const optimized=await sharp(input,{limitInputPixels:40_000_000}).rotate().resize(body.kind==='logo'?1200:2400,body.kind==='logo'?1200:2400,{fit:'inside',withoutEnlargement:true}).webp({quality:88}).toBuffer();
        body.data=optimized.toString('base64');
      }
    }
    const asset=await adminRequest('/site-assets',{method:'POST',body:JSON.stringify(body)});
    return Response.json({ok:true,asset});
  }catch(error){console.error('[branding upload]',error.message);return Response.json({message:error.message||'Upload failed. Please retry.'},{status:400});}
}
