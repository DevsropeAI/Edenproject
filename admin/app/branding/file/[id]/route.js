import {cookies} from 'next/headers';
import {sessionCookie,validSession} from '../../../../admin-auth';
import {adminRequest} from '../../../admin-api';
export async function GET(_req,{params}){if(!validSession((await cookies()).get(sessionCookie)?.value))return new Response('Unauthorized',{status:401});const {id}=await params;if(id!=='logo'&&!/^[a-f0-9-]{36}$/.test(id))return new Response('Not found',{status:404});try{const f=await adminRequest('/site-assets/'+id+'/file');return new Response(Buffer.from(f.data,'base64'),{headers:{'Content-Type':f.mimeType,'X-Content-Type-Options':'nosniff','Cache-Control':'no-store','Content-Disposition':f.mimeType==='application/pdf'?'attachment; filename="flyer.pdf"':'inline'}});}catch{return new Response('File unavailable',{status:404});}}
