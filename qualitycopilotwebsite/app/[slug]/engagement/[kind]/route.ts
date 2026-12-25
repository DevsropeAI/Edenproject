import { apiBase } from '@/lib/contractor-source';

async function existingPOST(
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

export async function POST(
  ...args:Parameters<typeof existingPOST>
){
  const request=args[0];
  const url=new URL(request.url);

  if(!url.pathname.endsWith('/engagement/reviews')){
    return existingPOST(...args);
  }

  if(request.headers.get('origin')!==url.origin){
    return Response.json(
      {message:'Invalid request origin.'},
      {status:403}
    );
  }

  const cookie=request.headers.get('cookie')??'';

  const token=cookie.split(';')
    .map(value=>value.trim())
    .find(value=>value.startsWith('qc_review_session='))
    ?.slice('qc_review_session='.length);

  if(!token){
    return Response.json(
      {message:'Sign in to submit a review.'},
      {status:401}
    );
  }

  const {slug,kind}=await args[1].params;

  if(kind!=='reviews'||!slug||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||slug.length>160){
    return Response.json(
      {message:'Contractor unavailable.'},
      {status:404}
    );
  }

  try{
    const reader=request.body?.getReader();

    if(!reader){
      return Response.json(
        {message:'Missing submission.'},
        {status:400}
      );
    }

    const chunks:Uint8Array[]=[];
    let size=0;

    while(true){
      const {done,value}=await reader.read();
      if(done)break;

      size+=value.byteLength;

      if(size>32768){
        await reader.cancel();

        return Response.json(
          {message:'Submission too large.'},
          {status:413}
        );
      }

      chunks.push(value);
    }

    let body;

    try{
      body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    }catch{
      return Response.json(
        {message:'Invalid submission.'},
        {status:400}
      );
    }

    if(!body||typeof body!=='object'||Array.isArray(body)){
      return Response.json(
        {message:'Invalid submission.'},
        {status:400}
      );
    }

    const base=(
      process.env.EDEN_API_URL||
      'http://127.0.0.1:3001/api'
    ).replace(/\/$/,'');

    const response=await fetch(
      base+'/public-contractors/'+slug+'/reviews',
      {
        method:'POST',
        headers:{
          'Content-Type':'application/json',
          Authorization:'Bearer '+token
        },
        body:JSON.stringify({
          rating:body.rating,
          message:body.message,
          completionDate:body.completionDate
        }),
        cache:'no-store',
        signal:AbortSignal.timeout(15000)
      }
    );

    return Response.json(await response.json(),{
      status:response.status,
      headers:{'Cache-Control':'no-store'}
    });
  }catch{
    return Response.json(
      {message:'Unable to submit your review.'},
      {status:503}
    );
  }
}
