// Same-origin catalog previews also work when the backend URL is private to Next.js.
export async function GET(request,{params}) {
  const {file}=await params;
  if(!/^[a-f0-9]{64}\.(jpg|png|webp)$/.test(file))return new Response('Not found',{status:404});
  const base=process.env.EDEN_API_URL||'http://127.0.0.1:3001/api';
  try {
    const response=await fetch(base.replace(/\/$/,'')+'/service-images/'+file,{signal:AbortSignal.timeout(10000)});
    if(!response.ok)return new Response('Image unavailable',{status:404});
    return new Response(response.body,{headers:{'Content-Type':response.headers.get('content-type')||'application/octet-stream','Cache-Control':'public, max-age=3600','X-Content-Type-Options':'nosniff'}});
  } catch {return new Response('Image unavailable',{status:503});}
}
