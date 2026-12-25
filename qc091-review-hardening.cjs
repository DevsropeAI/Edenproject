const fs=require('fs');
const assert=require('assert');
const staged=new Map();

const read=p=>fs.readFileSync(p,'utf8').replace(/\r\n/g,'\n');

function replace(s,a,b){
  assert(s.includes(a),'Missing anchor: '+a);
  return s.replace(a,b);
}

// 1. Restore bounded request reading and timeout.

const proxyPath=
  'qualitycopilotwebsite/app/[slug]/engagement/[kind]/route.ts';

let proxy=read(proxyPath);

proxy=replace(
  proxy,
  '    const body=await request.json();',
  `    const reader=request.body?.getReader();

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
    }`
);

const reviewStart=proxy.indexOf('export async function POST(');
assert(reviewStart>=0);

const before=proxy.slice(0,reviewStart);
let reviewProxy=proxy.slice(reviewStart);

reviewProxy=replace(
  reviewProxy,
  "        cache:'no-store'",
  "        cache:'no-store',\n        signal:AbortSignal.timeout(15000)"
);

reviewProxy=replace(
  reviewProxy,
  "  const slug=url.pathname.split('/').filter(Boolean)[0];",
  "  const {slug,kind}=await args[1].params;"
);

reviewProxy=replace(
  reviewProxy,
  "  if(!slug||!/^[a-z0-9-]{1,160}$/.test(slug)){",
  "  if(kind!=='reviews'||!slug||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||slug.length>160){"
);

proxy=before+reviewProxy;

staged.set(proxyPath,proxy);

// 2. Native customer review identity cleanup.
// Existing authenticated Dio interceptor supplies the token.

const nativePath=
  'customer_app/lib/features/home/presentation/screens/qc_profile_reviews.dart';

let native=read(nativePath);

native=replace(
  native,
  '  final _name = TextEditingController();\n',
  ''
);

native=replace(
  native,
  '  final _email = TextEditingController();\n',
  ''
);

native=replace(
  native,
  "              'name': _name.text.trim(),\n",
  ''
);

native=replace(
  native,
  "              'email': _email.text.trim(),\n",
  ''
);

native=replace(
  native,
  '    _name.dispose();\n',
  ''
);

native=replace(
  native,
  '    _email.dispose();\n',
  ''
);

native=replace(
  native,
  `                  field(_name, 'Name', 120),
                  field(
                    _email,
                    'Email',
                    254,
                    keyboard: TextInputType.emailAddress,
                  ),`,
  `                  const Text(
                    'Your review will use your customer account name.',
                    style: TextStyle(
                      fontSize: 13,
                      color: Colors.black54,
                    ),
                  ),
                  const SizedBox(height: 12),`
);

native=replace(
  native,
  `          if (label == 'Email' &&
              (!text.contains('@') || !text.contains('.'))) {
            return 'Enter a valid email';
          }
`,
  ''
);

if(!native.includes("import 'package:dio/dio.dart';")){
  native="import 'package:dio/dio.dart';\n"+native;
}

native=replace(
  native,
  `    } catch (_) {
      if (mounted) {
        setState(() {
          _sending = false;
          _error = 'Unable to submit your review. Please try again.';
        });
      }
    }`,
  `    } catch (error) {
      var message = 'Unable to submit your review. Please try again.';

      if (error is DioException) {
        final status = error.response?.statusCode;

        if (status == 401) {
          message = 'Please sign in to your customer account.';
        } else if (status == 403) {
          message = 'Only eligible customer accounts can submit reviews.';
        } else if (status == 429) {
          message = 'Too many submissions. Please try again later.';
        }
      }

      if (mounted) {
        setState(() {
          _sending = false;
          _error = message;
        });
      }
    }`
);

assert(!native.includes('_name.text'));
assert(!native.includes('_email.text'));

staged.set(nativePath,native);

// 3. Bound website login requests.

const sessionPath=
  'qualitycopilotwebsite/app/api/review-session/route.ts';

let session=read(sessionPath);

session=replace(
  session,
  '    const body=await request.json();',
  `    const reader=request.body?.getReader();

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
    }`
);

session=session.replace(
  /cache:'no-store'(\s*\n)/g,
  "cache:'no-store',\n      signal:AbortSignal.timeout(15000)$1"
);

staged.set(sessionPath,session);

// 4. Write only after all assertions pass.

for(const [path,source] of staged){
  fs.writeFileSync(path,source);
  console.log('UPDATED:',path);
}

console.log('QC091 review hardening completed.');