import { apiBase } from '@/lib/contractor-source';

export async function POST(
  request: Request,
  context: {params: Promise<{slug:string;kind:string}>}
){
  const {slug,kind}=await context.params;
  if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||slug.length>160||
    !['messages','reviews'].includes(kind)){
    return Response.json({message:'Unavailable.'},{status:404});
  }
  if(request.headers.get('sec-fetch-site')==='cross-site'){
    return Response.json({message:'Request not allowed.'},{status:403});
  }
  try{
    const reader=request.body?.getReader();
    if(!reader)return Response.json({message:'Missing submission.'},{status:400});
    const chunks:Uint8Array[]=[];
    let size=0;
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>32768){
        await reader.cancel();
        return Response.json({message:'Submission too large.'},{status:413});
      }
      chunks.push(value);
    }
    let body;
    try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}
    catch{return Response.json({message:'Invalid submission.'},{status:400});}
    const response=await fetch(`${apiBase()}/public-contractors/${slug}/${kind}`,{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify(body),
      cache:'no-store',
      signal:AbortSignal.timeout(15000)
    });
    if(response.ok)return Response.json({success:true});
    const result=await response.json().catch(()=>({}));
    const status=response.status;
    return Response.json({
      message:status<500&&typeof result.message==='string'
        ?result.message:'Unable to submit. Please try again.'
    },{status});
  }catch{
    return Response.json({message:'Service temporarily unavailable.'},{status:503});
  }
}
