import {apiBase} from '@/lib/contractor-source';

async function handle(request:Request){
  const url=new URL(request.url);
  const slug=url.searchParams.get('slug')||'';
  const id=url.searchParams.get('id')||'';

  if(!/^[a-z0-9-]{1,160}$/.test(slug)||
     !/^[a-f0-9-]{36}$/.test(id)){
    return Response.json({message:'Invalid review.'},{status:400});
  }

  const write=request.method==='POST';

  if(write&&request.headers.get('origin')!==url.origin){
    return Response.json({message:'Invalid origin.'},{status:403});
  }

  const token=(request.headers.get('cookie')||'')
    .split(';').map(value=>value.trim())
    .find(value=>value.startsWith('qc_review_session='))
    ?.slice('qc_review_session='.length);

  if(write&&!token){
    return Response.json({message:'Please sign in.'},{status:401});
  }

  try{
    let body:string|undefined;

    if(write){
      const input=await request.text();

      if(input.length>256){
        return Response.json({message:'Invalid request.'},{status:413});
      }

      const value=JSON.parse(input);

      if(typeof value?.liked!=='boolean'){
        return Response.json({message:'Invalid request.'},{status:400});
      }

      body=JSON.stringify({liked:value.liked});
    }

    const headers:Record<string,string>={
      'Content-Type':'application/json'
    };

    if(token)headers.Authorization='Bearer '+token;

    const response=await fetch(
      apiBase()+'/public-contractors/'+slug+'/reviews/'+id+'/like',
      {
        method:request.method,
        headers,
        body,
        cache:'no-store',
        signal:AbortSignal.timeout(10000)
      }
    );

    const result=await response.json();

    return Response.json(result,{
      status:response.status,
      headers:{'Cache-Control':'private, no-store'}
    });
  }catch{
    return Response.json(
      {message:'Unable to update review.'},
      {status:503}
    );
  }
}

export const GET=handle;
export const POST=handle;