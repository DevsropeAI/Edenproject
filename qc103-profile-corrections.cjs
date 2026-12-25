const fs=require('node:fs');
const assert=require('node:assert/strict');
const cp=require('node:child_process');
const changes=new Map();

function read(file){
  return changes.get(file)??fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n');
}

function replace(file,before,after){
  const s=read(file);
  assert.equal(s.split(before).length-1,1,'Anchor mismatch: '+file+' '+before);
  changes.set(file,s.replace(before,()=>after));
}

function cut(file,start,end,replacement=''){
  const s=read(file);
  const a=s.indexOf(start);
  const b=s.indexOf(end,a+start.length);
  assert(a>=0&&b>a,'Missing anchors: '+file);
  changes.set(file,s.slice(0,a)+replacement+s.slice(b));
}

// 1. Restore guest written reviews.
// Keep rate limits, validation and pending admin approval.

const server='backend/server.mjs';

replace(server,
  "import {customerReviewBody} from './customer-review-auth.mjs';\n",
  ''
);

cut(server,
  "      const reviewAuthorization=req.headers.authorization??'';",
  '    }\n\n    const reviewInteraction=',
  '      return engagement.submitReview(profileSubmission[1],body);\n'
);

const engagement='backend/contractor-profile-engagement.mjs';

replace(engagement,
  '  async function submitReview(slug,body,reviewerId){',
  '  async function submitReview(slug,body){'
);

cut(engagement,
  '      if(!reviewerId){',
  "      await checkFrequency(query,'contractor_profile_review_submissions'"
);

// 2. Restore original public website review submission.

const proxy='qualitycopilotwebsite/app/[slug]/engagement/[kind]/route.ts';

const proxySource=read(proxy);
const proxyEnd=proxySource.indexOf('\nexport async function POST(');
assert(proxyEnd>0);

changes.set(proxy,proxySource.slice(0,proxyEnd)
  .replace('async function existingPOST(','export async function POST(')+'\n');

const form='qualitycopilotwebsite/components/profile-engagement.tsx';

replace(form,
  "import {QcReviewSignin} from './qc-review-signin';\n",
  ''
);

replace(form,
  "  const [reviewCustomer,setReviewCustomer]=useState('');\n  const [checkingSession,setCheckingSession]=useState(false);\n",
  ''
);

cut(form,
  '    if(review){\n      setCheckingSession(true);',
  '  }\n\n  async function submit'
);

replace(form,
  "      if(response.status===401&&review){\n        setReviewCustomer('');\n      }\n",
  ''
);

cut(form,
  '        </div>:review&&checkingSession',
  '<form onSubmit={submit}>',
  '        </div>:'
);

replace(form,
  '          {review\n            ?<p>Reviewing as <strong>{reviewCustomer}</strong></p>\n            :<>\n',
  ''
);

replace(form,
  '            </>}\n          {review?<small>',
  '          {review?<small>'
);

// 3. Plain text services and areas.
// Keep all real service names and existing data sources.

const page='qualitycopilotwebsite/app/[slug]/page.tsx';

replace(page,
  '{services.map(service => <li key={service.id}><Link className="discovery-back" href={serviceUrl(service.id)}>{service.title} ↗</Link></li>)}',
  '{services.map(service => <li key={service.id}>{service.title}</li>)}'
);

replace(page,
  'import { getServices, serviceUrl }',
  'import { getServices }'
);

replace(page,
  '<section id="services" className="cp-section">',
  '<section id="services" className="cp-section qc-compact-details">'
);

replace(page,
  '<section id="areas" className="cp-section">',
  '<section id="areas" className="cp-section qc-compact-details">'
);

// Scope styles strictly to these two profile sections.

const css='qualitycopilotwebsite/components/profile-sections-v4.css';

changes.set(css,read(css)+`

/* QC103: compact plain-text profile details */
#services.qc-compact-details,
#areas.qc-compact-details {
  padding: 16px !important;
  margin: 0 !important;
  border: 0 !important;
  border-top: 16px solid #f3f3f3 !important;
  box-sizing: border-box;
}

#services.qc-compact-details h2,
#areas.qc-compact-details h2 {
  font-size: 16px !important;
  line-height: 23px !important;
  font-weight: 600 !important;
  margin: 0 0 16px !important;
  color: #292929 !important;
}

#services.qc-compact-details .cp-list,
#areas.qc-compact-details .cp-list {
  display: flex !important;
  flex-direction: column !important;
  align-items: stretch !important;
  gap: 8px !important;
  padding: 0 !important;
  margin: 0 !important;
  list-style: none !important;
}

#services.qc-compact-details .cp-list li,
#areas.qc-compact-details .cp-list li {
  display: block !important;
  font-size: 16px !important;
  line-height: 23px !important;
  font-weight: 400 !important;
  color: #292929 !important;
  text-decoration: none !important;
  padding: 0 !important;
  margin: 0 !important;
  min-height: 0 !important;
  height: auto !important;
  border: 0 !important;
  background: transparent !important;
}

#services.qc-compact-details .cp-list li::before,
#services.qc-compact-details .cp-list li::after,
#areas.qc-compact-details .cp-list li::before,
#areas.qc-compact-details .cp-list li::after {
  content: none !important;
}
`);

// 4. Native apps: same compact service and area text.

const roots=[
  'lib/features/home/presentation/screens/',
  'customer_app/lib/features/home/presentation/screens/'
];

for(const root of roots){
  const file=root+'contractor_public_profile.dart';
  let s=read(file);

  for(const [id,title] of [
    ['services','Services Provided'],
    ['areas','Areas Served']
  ]){
    const a=s.indexOf("_section('"+id+"', '"+title+"', [");
    const b=s.indexOf('                        ]),',a);
    assert(a>=0&&b>a&&b-a<2500);

    const block=s.slice(a,b);
    assert(block.includes('EdgeInsets.only(bottom: 12)'));

    s=s.slice(0,a)+block.replace(
      'EdgeInsets.only(bottom: 12)',
      'EdgeInsets.only(bottom: 8)'
    )+s.slice(b);
  }

  changes.set(file,s);
}

// 5. Restore name/email fields in customer review dialog.
// Reuse the existing form, date picker and rating controls.

const customer=roots[1]+'qc_profile_reviews.dart';

replace(customer,
  '  final _message = TextEditingController();',
  '  final _name = TextEditingController();\n  final _email = TextEditingController();\n  final _message = TextEditingController();'
);

replace(customer,
  "              'rating': _rating,",
  "              'name': _name.text.trim(),\n              'email': _email.text.trim(),\n              'rating': _rating,"
);

replace(customer,
  '    _message.dispose();',
  '    _name.dispose();\n    _email.dispose();\n    _message.dispose();'
);

replace(customer,
  "field(_message, 'Your experience', 3000, lines: 5),",
  "field(_name, 'Your name', 120),\n              field(_email, 'Email address', 254),\n              field(_message, 'Your experience', 3000, lines: 5),"
);

replace(customer,
  "message = 'Please sign in to your customer account.';",
  "message = 'Unable to submit your review. Please try again.';"
);

// Verify guest submission no longer contains a role gate.

assert(!read(server).includes('customerReviewBody('));
assert(!read(form).includes('QcReviewSignin'));
assert(!read(proxy).includes('qc_review_session'));

const originals=new Map();

try{
  for(const [file,s] of changes){
    originals.set(file,fs.readFileSync(file));
    fs.writeFileSync(file,s);
  }

  for(const file of [server,engagement]){
    const result=cp.spawnSync(process.execPath,['--check',file],{stdio:'inherit'});
    assert.equal(result.status,0);
  }

  for(const file of changes.keys())console.log('UPDATED '+file);
}catch(error){
  for(const [file,original] of originals)fs.writeFileSync(file,original);
  throw error;
}

console.log('Guest written reviews restored.');
console.log('Admin approval and existing reviews preserved.');
console.log('Compact plain-text services and areas applied.');