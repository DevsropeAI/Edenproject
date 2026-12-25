const fs = require('fs');
const assert = require('assert');
const staged = new Map();

const read = p =>
  fs.readFileSync(p,'utf8').replace(/\r\n/g,'\n');

function replace(s,a,b){
  assert(s.includes(a),'Missing anchor: '+a);
  return s.replace(a,b);
}

// ==========================================
// 1. COMPLETE BACKEND REPLY API
// ==========================================

const routePath =
  'backend/contractor-showcase-routes.mjs';

let routes = read(routePath);

const routeAnchor = '  const reviewDecision=';

assert(routes.includes(routeAnchor));
assert(!routes.includes('engagement.replyToReview'));

routes = replace(routes,routeAnchor,
String.raw`  const reviewReply=/^\/review-replies\/([a-f0-9-]{36})$/.exec(suffix);
  if(reviewReply){
    if(method!=='POST')fail(405,'Method not allowed.');
    if(!engagement)fail(503,'Profile engagement unavailable.');
    return engagement.replyToReview(
      contractorId,reviewReply[1],await read()
    );
  }

`+routeAnchor);

staged.set(routePath,routes);

// ==========================================
// 2. AUTHENTICATED ADMIN ACTION BRIDGE
// ==========================================

const bridgePath = 'admin/app/showcase-actions.js';
let bridge = read(bridgePath);

bridge = replace(
  bridge,
  "  else if(action==='moderateReview'&&id)suffix='/review-submissions';",
  `  else if(action==='moderateReview'&&id)suffix='/review-submissions';
  else if(action==='replyToReview'&&id)suffix='/review-replies';`
);

bridge = replace(
  bridge,
  "['profile','logo','publication','slug'].includes(action)",
  "['profile','logo','publication','slug','replyToReview'].includes(action)"
);

staged.set(bridgePath,bridge);

// ==========================================
// 3. RETURN EXISTING BUSINESS REPLIES
// ==========================================

const engagementPath =
  'backend/contractor-profile-engagement.mjs';

let engagement = read(engagementPath);

engagement = replace(
  engagement,
  `      SELECT id,reviewer_name AS name,reviewer_email AS email,
      rating,message,DATE_FORMAT(completion_date,'%Y-%m-%d') AS completionDate,
      moderation_status AS status,created_at AS createdAt,
      moderated_at AS moderatedAt
      FROM contractor_profile_review_submissions
      WHERE contractor_id=?
      ORDER BY created_at DESC,id DESC LIMIT 200`,
  `      SELECT m.id,m.reviewer_name AS name,m.reviewer_email AS email,
      m.rating,m.message,DATE_FORMAT(m.completion_date,'%Y-%m-%d') AS completionDate,
      m.moderation_status AS status,m.created_at AS createdAt,
      m.moderated_at AS moderatedAt,
      COALESCE(r.business_reply,'') AS businessReply
      FROM contractor_profile_review_submissions m
      LEFT JOIN contractor_profile_reviews r
        ON r.contractor_id=m.contractor_id AND r.id=m.id
      WHERE m.contractor_id=?
      ORDER BY m.created_at DESC,m.id DESC LIMIT 200`
);

engagement = replace(
  engagement,
  "m.moderated_at AS moderatedAt\";",
  "m.moderated_at AS moderatedAt,COALESCE(r.business_reply,'') AS businessReply\";"
);

engagement = replace(
  engagement,
  "      ' WHERE '+conditions.join(' AND ');",
  `      (isMessage?'':' LEFT JOIN contractor_profile_reviews r ON r.contractor_id=m.contractor_id AND r.id=m.id')+
      ' WHERE '+conditions.join(' AND ');`
);

engagement = replace(
  engagement,
  '    validateId(id);\n\n    if(typeof body?.businessReply',
  '    id=validateId(id);\n\n    if(typeof body?.businessReply'
);

assert(engagement.includes('async function replyToReview'));
assert(engagement.includes(
  'reviews,moderateReview,replyToReview'
));

staged.set(engagementPath,engagement);

// ==========================================
// 4. GLOBAL ADMIN REVIEW INBOX
// ==========================================

const inboxPath = 'admin/app/profile-inbox.js';
let inbox = read(inboxPath);

inbox = replace(
  inbox,
  "  const [notice,setNotice]=useState('');",
  `  const [notice,setNotice]=useState('');
  const [replyDrafts,setReplyDrafts]=useState({});`
);

inbox = replace(
  inbox,
  '  return <div className="qc-inbox">',
  `  async function saveBusinessReply(item){
    if(busy||item.status!=='approved')return;

    const key=item.contractorId+':'+item.id;
    const businessReply=(
      replyDrafts[key]??item.businessReply??''
    ).trim();

    setBusy(item.id);
    setError('');
    setNotice('');

    try{
      const response=await showcaseAction(
        item.contractorId,
        'replyToReview',
        item.id,
        {businessReply}
      );

      if(!response.ok)throw Error(response.message);

      setReplyDrafts(previous=>{
        const next={...previous};
        delete next[key];
        return next;
      });

      setNotice(businessReply
        ?'Business reply saved.'
        :'Business reply removed.');

      await refresh();
    }catch(error){
      setError(error.message);
    }finally{
      setBusy('');
    }
  }

  return <div className="qc-inbox">`
);

inbox = replace(
  inbox,
  '      const currentStatus=messages?',
  `      const replyKey=item.contractorId+':'+item.id;
      const replyValue=replyDrafts[replyKey]??item.businessReply??'';
      const currentStatus=messages?`
);

inbox = replace(
  inbox,
  '        <footer>',
  `        {!messages&&item.status==='approved'&&
          <div className="qc-inbox-business-reply">
            <label>
              Business reply
              <textarea
                rows={4}
                maxLength={3000}
                disabled={!!busy}
                value={replyValue}
                placeholder="Write a public response to this review"
                onChange={event=>setReplyDrafts(previous=>({
                  ...previous,
                  [replyKey]:event.target.value
                }))}
              />
            </label>
            <div className="qc-inbox-reply-actions">
              <small>{replyValue.length}/3000</small>
              <button
                type="button"
                disabled={!!busy||
                  replyValue.trim()===(item.businessReply??'').trim()}
                onClick={()=>saveBusinessReply(item)}>
                Save reply
              </button>
            </div>
          </div>}
        <footer>`
);

staged.set(inboxPath,inbox);

const cssPath='admin/app/profile-inbox.css';
let css=read(cssPath);

assert(!css.includes('.qc-inbox-business-reply'));

css+=`
.qc-inbox-business-reply {
  margin:16px 0;
  padding:16px;
  background:#fafafa;
  border:1px solid #e5e7eb;
  border-radius:6px;
}
.qc-inbox-business-reply label {
  display:block;
  font-size:14px;
  font-weight:600;
}
.qc-inbox-business-reply textarea {
  display:block;
  width:100%;
  box-sizing:border-box;
  margin-top:8px;
  padding:12px;
  border:1px solid #ccc;
  border-radius:4px;
  background:#fff;
  font:inherit;
  font-weight:400;
  resize:vertical;
}
.qc-inbox-reply-actions {
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:12px;
  margin-top:8px;
}
.qc-inbox-reply-actions small {
  color:#666;
}
.qc-inbox-reply-actions button:disabled {
  opacity:.5;
  cursor:not-allowed;
}
`;

staged.set(cssPath,css);

// ==========================================
// 5. DEDICATED REPLY ROUTING TESTS
// ==========================================

const testPath=
  'backend/contractor-profile-reply.test.mjs';

assert(!fs.existsSync(testPath));

const tests=String.raw`
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source=fs.readFileSync(
  new URL('./contractor-profile-engagement.mjs',import.meta.url),
  'utf8'
);

const start=source.indexOf('  async function replyToReview(');
const end=source.indexOf('  async function moderateReview(',start);

assert(start>=0&&end>start);

const contractor='a'.repeat(64);
const id='12345678-1234-4123-8123-123456789abc';

function fixture({
  status='approved',
  exists=true,
  published=true,
  enabled=true
}={}){
  const calls=[];
  const fail=(status,message)=>{
    throw Object.assign(new Error(message),{status});
  };

  const context={
    ready(){
      if(!enabled)fail(503,'Unavailable');
    },
    validateId(value){
      if(value!==id)fail(400,'Invalid ID');
      return value;
    },
    fail,
    transaction:async work=>work(async(sql,...args)=>{
      calls.push({sql,args});

      if(sql.startsWith('SELECT id,moderation_status')){
        return exists?[{id,moderation_status:status}]:[];
      }

      if(sql.startsWith('SELECT id FROM')){
        return published?[{id}]:[];
      }

      if(sql.startsWith('UPDATE')){
        return {affectedRows:1};
      }

      throw Error('Unexpected SQL');
    })
  };

  const reply=vm.runInNewContext(
    source.slice(start,end)+'\nreplyToReview',
    context
  );

  return {reply,calls};
}

test('approved review accepts a business reply',async()=>{
  const {reply,calls}=fixture();
  const result=await reply(contractor,id,{
    businessReply:' Thank you for your feedback. '
  });

  assert.equal(result.success,true);
  assert.equal(result.businessReply,'Thank you for your feedback.');
  assert.equal(calls.length,3);
  assert.equal(
    calls[2].sql,
    'UPDATE contractor_profile_reviews SET business_reply=? WHERE contractor_id=? AND id=?'
  );
  assert.deepEqual(calls[2].args,[
    'Thank you for your feedback.',contractor,id
  ]);
});

test('empty reply removes existing response',async()=>{
  const {reply,calls}=fixture();
  await reply(contractor,id,{businessReply:''});
  assert.equal(calls[2].args[0],'');
});

for(const status of ['pending','rejected']){
  test(status+' review cannot receive a reply',async()=>{
    const {reply,calls}=fixture({status});
    await assert.rejects(
      reply(contractor,id,{businessReply:'Hello'}),
      error=>error.status===409
    );
    assert.equal(calls.length,1);
  });
}

test('another contractor submission is unavailable',async()=>{
  const {reply,calls}=fixture({exists:false});
  await assert.rejects(
    reply(contractor,id,{businessReply:'Hello'}),
    error=>error.status===404
  );
  assert.equal(calls.length,1);
  assert.equal(calls[0].args[0],contractor);
});

test('unpublished review cannot receive reply',async()=>{
  const {reply,calls}=fixture({published:false});
  await assert.rejects(
    reply(contractor,id,{businessReply:'Hello'}),
    error=>error.status===404
  );
  assert.equal(calls.length,2);
});

for(const value of [null,123,{},'x'.repeat(3001)]){
  test('invalid reply is rejected before SQL',async()=>{
    const {reply,calls}=fixture();
    await assert.rejects(
      reply(contractor,id,{businessReply:value}),
      error=>error.status===400
    );
    assert.equal(calls.length,0);
  });
}

test('disabled engagement cannot write replies',async()=>{
  const {reply,calls}=fixture({enabled:false});
  await assert.rejects(
    reply(contractor,id,{businessReply:'Hello'}),
    error=>error.status===503
  );
  assert.equal(calls.length,0);
});

test('invalid review ID cannot write replies',async()=>{
  const {reply,calls}=fixture();
  await assert.rejects(
    reply(contractor,'invalid',{businessReply:'Hello'}),
    error=>error.status===400
  );
  assert.equal(calls.length,0);
});
`;

staged.set(testPath,tests);

// Validate all anchors before writing any files.

for(const [path,source] of staged){
  fs.writeFileSync(path,source);
  console.log('UPDATED:',path);
}

console.log('QC086: reply integration completed.');