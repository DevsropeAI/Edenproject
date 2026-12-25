import {NextRequest,NextResponse} from 'next/server';

const base=()=>{
  return (
    process.env.EDEN_API_URL ||
    'http://127.0.0.1:3001/api'
  ).replace(/\/$/,'');
};

const cookieName='qc_review_session';

function json(data:unknown,status=200){
  return NextResponse.json(data,{
    status,
    headers:{'Cache-Control':'no-store'}
  });
}

function sameOrigin(request:NextRequest){
  const origin=request.headers.get('origin');
  return !!origin && origin===request.nextUrl.origin;
}

export async function GET(request:NextRequest){
  const token=request.cookies.get(cookieName)?.value;

  if(!token)return json({authenticated:false});

  try{
    const response=await fetch(base()+'/auth/me',{
      headers:{Authorization:'Bearer '+token},
      cache:'no-store',
      signal:AbortSignal.timeout(15000)
    });

    if(!response.ok)return json({authenticated:false});

    const user=await response.json();

    return json({
      authenticated:true,
      name:typeof user.name==='string'?user.name:'Customer'
    });
  }catch{
    return json({authenticated:false},503);
  }
}

export async function POST(request:NextRequest){
  if(!sameOrigin(request)){
    return json({message:'Invalid request origin.'},403);
  }

  try{
    const reader=request.body?.getReader();

    if(!reader)return json({message:'Missing credentials.'},400);

    const chunks:Uint8Array[]=[];
    let size=0;

    while(true){
      const {done,value}=await reader.read();
      if(done)break;

      size+=value.byteLength;

      if(size>8192){
        await reader.cancel();
        return json({message:'Request too large.'},413);
      }

      chunks.push(value);
    }

    let body;

    try{
      body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    }catch{
      return json({message:'Invalid request.'},400);
    }

    if(!body||typeof body!=='object'||Array.isArray(body)){
      return json({message:'Invalid request.'},400);
    }

    if(
      typeof body.email!=='string' ||
      body.email.length>254 ||
      typeof body.password!=='string' ||
      body.password.length>256
    ){
      return json({message:'Enter valid credentials.'},400);
    }

    const response=await fetch(base()+'/auth/login',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({
        email:body.email.trim(),
        password:body.password
      }),
      cache:'no-store',
      signal:AbortSignal.timeout(15000)
    });

    const data=await response.json();

    if(!response.ok){
      return json({
        message:data.message||'Unable to sign in.'
      },response.status);
    }

    if(typeof data.token!=='string'){
      return json({message:'Invalid session response.'},502);
    }

    const result=json({
      authenticated:true,
      name:data.user?.name||'Customer'
    });

    result.cookies.set(cookieName,data.token,{
      httpOnly:true,
      secure:process.env.NODE_ENV==='production',
      sameSite:'strict',
      path:'/',
      maxAge:30*86400
    });

    return result;
  }catch{
    return json({message:'Unable to sign in.'},503);
  }
}

export async function DELETE(request:NextRequest){
  if(!sameOrigin(request)){
    return json({message:'Invalid request origin.'},403);
  }

  const token=request.cookies.get(cookieName)?.value;

  if(token){
    try{
      await fetch(base()+'/auth/logout',{
        method:'POST',
        headers:{Authorization:'Bearer '+token},
        cache:'no-store',
      signal:AbortSignal.timeout(15000)
      });
    }catch{
      // Always clear the local session cookie.
    }
  }

  const response=json({authenticated:false});

  response.cookies.set(cookieName,'',{
    httpOnly:true,
    secure:process.env.NODE_ENV==='production',
    sameSite:'strict',
    path:'/',
    maxAge:0
  });

  return response;
}