const fs=require('fs');
const assert=require('assert');
const staged=new Map();

const read=p=>fs.readFileSync(p,'utf8').replace(/\r\n/g,'\n');

function replace(s,a,b){
  assert(s.includes(a),'Missing anchor: '+a);
  return s.replace(a,b);
}

// Backend HTTP authorization.
// Keep existing guest messaging unchanged.

const serverPath='backend/server.mjs';
let server=read(serverPath);

assert(!server.includes('customer-review-auth.mjs'));

server=
  "import {customerReviewBody} from './customer-review-auth.mjs';\n"+
  server;

server=replace(
  server,
  '      return engagement.submitReview(profileSubmission[1],body);',
  `      const reviewAuthorization=req.headers.authorization??'';

      if(typeof reviewAuthorization!=='string'||
        !reviewAuthorization.startsWith('Bearer ')){
        fail(401,'Sign in to submit a review.');
      }

      const reviewSession=digest(reviewAuthorization.slice(7));

      const reviewUser=await first(
        'SELECT users.* FROM sessions JOIN users ON users.id=sessions.user_id WHERE sessions.token=? AND sessions.expires>? AND users.blocked=0',
        reviewSession,Date.now()
      );

      const reviewBody=customerReviewBody(reviewUser,body);

      return engagement.submitReview(
        profileSubmission[1],reviewBody,reviewUser.id
      );`
);

staged.set(serverPath,server);

// Reject self-reviews within the transaction.

const engagementPath=
  'backend/contractor-profile-engagement.mjs';

let engagement=read(engagementPath);

engagement=replace(
  engagement,
  'async function submitReview(slug,body){',
  'async function submitReview(slug,body,reviewerId){'
);

engagement=replace(
  engagement,
  "      await checkFrequency(query,'contractor_profile_review_submissions','reviewer_email',owner,address);",
  `      if(!reviewerId){
        fail(401,'Sign in to submit a review.');
      }

      if(owner===reviewerId){
        fail(403,'You cannot review your own business.');
      }

      await checkFrequency(query,'contractor_profile_review_submissions','reviewer_email',owner,address);`
);

staged.set(engagementPath,engagement);

// Same-origin website review proxy.
// Preserve the existing messaging proxy implementation.

const proxyPath=
  'qualitycopilotwebsite/app/[slug]/engagement/[kind]/route.ts';

let proxy=read(proxyPath);

assert(!proxy.includes('qc_review_session'));

const postPattern=/export\s+async\s+function\s+POST\s*\(/;

assert(postPattern.test(proxy),'Unexpected website proxy');

proxy=proxy.replace(
  postPattern,
  'async function existingPOST('
);

proxy+=`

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

  const slug=url.pathname.split('/').filter(Boolean)[0];

  if(!slug||!/^[a-z0-9-]{1,160}$/.test(slug)){
    return Response.json(
      {message:'Contractor unavailable.'},
      {status:404}
    );
  }

  try{
    const body=await request.json();

    const base=(
      process.env.EDEN_API_URL||
      'http://127.0.0.1:3001/api'
    ).replace(/\\/$/,'');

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
        cache:'no-store'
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
`;

staged.set(proxyPath,proxy);

// Website review login UI.

const webPath=
  'qualitycopilotwebsite/components/profile-engagement.tsx';

let web=read(webPath);

web=replace(
  web,
  "import styles from './profile-engagement.module.css';",
  `import styles from './profile-engagement.module.css';
import {QcReviewSignin} from './qc-review-signin';`
);

web=replace(
  web,
  "  const review=kind==='reviews';",
  `  const review=kind==='reviews';
  const [reviewCustomer,setReviewCustomer]=useState('');
  const [checkingSession,setCheckingSession]=useState(false);`
);

web=replace(
  web,
  '    dialog.current?.showModal();\n  }',
  `    dialog.current?.showModal();

    if(review){
      setCheckingSession(true);
      setReviewCustomer('');

      fetch('/api/review-session',{cache:'no-store'})
        .then(response=>response.json())
        .then(data=>{
          if(data.authenticated){
            setReviewCustomer(data.name||'Customer');
          }
        })
        .catch(()=>{})
        .finally(()=>setCheckingSession(false));
    }
  }`
);

web=replace(
  web,
  "      if(!response.ok)throw Error(data.message||'Could not submit.');",
  `      if(response.status===401&&review){
        setReviewCustomer('');
      }

      if(!response.ok)throw Error(data.message||'Could not submit.');`
);

web=replace(
  web,
  '        </div>:<form onSubmit={submit}>',
  `        </div>:review&&checkingSession
          ?<p role="status">Checking your account...</p>
          :review&&!reviewCustomer
            ?<QcReviewSignin onSignedIn={name=>{
                setReviewCustomer(name);
                setError('');
              }}/>
            :<form onSubmit={submit}>`
);

web=replace(
  web,
  `          <label>Your name<input name="name" autoComplete="name" required maxLength={120} placeholder="Full name"/></label>
          <label>Email address<input name="email" type="email" autoComplete="email" required maxLength={254} placeholder="Email address"/></label>`,
  `          {review
            ?<p>Reviewing as <strong>{reviewCustomer}</strong></p>
            :<>
              <label>Your name<input name="name" autoComplete="name" required maxLength={120} placeholder="Full name"/></label>
              <label>Email address<input name="email" type="email" autoComplete="email" required maxLength={254} placeholder="Email address"/></label>
            </>}`
);

staged.set(webPath,web);

// Validate all anchors before changing existing files.

for(const [path,source] of staged){
  fs.writeFileSync(path,source);
  console.log('UPDATED:',path);
}

console.log('QC090 review authorization implemented.');