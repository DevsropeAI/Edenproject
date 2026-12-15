import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createEmailCampaigns} from './email-campaigns.mjs';
import {normalizeEmail,importRows,validateTemplate,campaignMessage,classifyMailError} from './email-campaign-content.mjs';

test('email import normalizes and deduplicates without merging distinct plus aliases',()=>{
  const parsed=importRows([{email:' Alice@Example.COM '},{email:'alice@example.com'},{email:'alice+work@example.com'},{email:'bad\n@example.com'},{email:'not an address'}]);
  assert.deepEqual(parsed.rows.map(r=>r.email),['alice@example.com','alice+work@example.com']);assert.equal(parsed.fileDuplicates,1);assert.equal(parsed.invalidCount,2);
  assert.equal(normalizeEmail('a..b@example.com'),null);assert.equal(normalizeEmail('alice@example.com\r\nBcc: x@example.com'),null);
});
test('templates validate placeholders, escape HTML and include private individual unsubscribe headers',()=>{
  const template=validateTemplate({name:'Welcome',subject:'Hello {{name}}',body:'Hi {{name}}\nWelcome to {{company}}'});
  assert.throws(()=>validateTemplate({...template,subject:'Hello\r\nBCC: hidden@example.com'}),{status:400});
  assert.throws(()=>validateTemplate({...template,body:'{{password}}'}),{status:400});
  const message=campaignMessage({id:'campaign',...template},{id:'job',email:'alice@example.test',name:'<b>Alice</b>',company:'A & B',unsubscribe_token:'a'.repeat(64)},{business_name:'Quality Copilot',postal_address:'Toronto, Canada',reply_to:'info@qualitycopilot.ca'},{from:'info@qualitycopilot.ca',publicBase:'https://backend.qualitycopilot.ca/api'});
  assert.equal(message.to,'alice@example.test');assert.equal(message.bcc,undefined);assert.match(message.html,/&lt;b&gt;Alice/);assert.ok(!message.html.includes('<b>Alice</b>'));
  assert.equal(message.headers['List-Unsubscribe-Post'],'List-Unsubscribe=One-Click');assert.match(message.text,/Unsubscribe: https:/);assert.equal(message.disableFileAccess,true);
});
test('SMTP outcomes distinguish retryable rejection, quotas, authentication and ambiguous delivery',()=>{
  assert.equal(classifyMailError({responseCode:451},1).status,'pending');assert.equal(classifyMailError({responseCode:451},3).status,'failed');
  assert.equal(classifyMailError({code:'EAUTH'},1).halt,true);
  assert.equal(classifyMailError({responseCode:550,response:'Daily sending limit exceeded'},1).cooldown,86400000);
  assert.equal(classifyMailError({responseCode:550,response:'5.1.1 user unknown'},1).bounce,true);
  assert.equal(classifyMailError({code:'ETIMEDOUT'},1).status,'unknown');assert.equal(classifyMailError({code:'ETIMEDOUT'},1).retry,undefined);
});

function fixture({smtpFailure,dailyLimit=200}={}){
  const stamp={value:Date.UTC(2026,11,15,9)},sent=[];
  const state={contacts:[],campaigns:[],templates:[],jobs:[],settings:{id:1,business_name:'Quality Copilot',postal_address:'Toronto, Canada',reply_to:'info@qualitycopilot.ca',daily_limit:dailyLimit,next_send_at_ms:0,halted:0,last_error:null}};
  let lock=false,snapshot;
  const copy=x=>structuredClone(x);
  async function execute(sql,a=[]){
    if(sql.startsWith('INSERT IGNORE INTO email_contacts')){let count=0;for(let i=0;i<a.length;i+=9){const [id,email,name,company,source,unsubscribe_token,consent_at_ms,created_at_ms,updated_at_ms]=a.slice(i,i+9);if(!state.contacts.some(c=>c.email===email)){state.contacts.push({id,email,name,company,source,unsubscribe_token,consent_at_ms,created_at_ms,updated_at_ms,status:'active'});count++;}}return [{affectedRows:count}];}
    if(sql.startsWith('SELECT * FROM email_templates WHERE'))return [[state.templates.find(t=>t.id===a[0])].filter(Boolean).map(copy)];
    if(sql.startsWith('INSERT INTO email_templates')){const [id,name,subject,body,created_at_ms,updated_at_ms]=a;state.templates.push({id,name,subject,body,created_at_ms,updated_at_ms});return [{affectedRows:1}];}
    if(sql.startsWith('INSERT INTO email_campaigns')){const [id,name,subject,body,interval_seconds,created_at_ms,updated_at_ms]=a;state.campaigns.push({id,name,subject,body,interval_seconds,created_at_ms,updated_at_ms,status:'draft',next_send_at_ms:0});return [{affectedRows:1}];}
    if(sql.startsWith('INSERT INTO email_campaign_recipients')){let contacts=state.contacts.filter(c=>c.status==='active');if(sql.includes('id IN ('))contacts=contacts.filter(c=>a.slice(2).includes(c.id));for(const c of contacts)state.jobs.push({id:randomUUID(),campaign_id:a[0],contact_id:c.id,email:c.email,name:c.name,company:c.company,status:'pending',attempts:0,next_attempt_at_ms:0,created_at_ms:a[1]});return [{affectedRows:contacts.length}];}
    if(sql.startsWith('SELECT * FROM email_campaign_settings'))return [[copy(state.settings)]];
    if(sql.startsWith("SELECT COUNT(*) AS n,MIN(")){const rows=state.jobs.filter(j=>['sent','sending','unknown'].includes(j.status)&&(j.sent_at_ms??j.started_at_ms)>=a[0]);return [[{n:rows.length,first_at:Math.min(...rows.map(j=>j.sent_at_ms??j.started_at_ms))}]];}
    if(sql.startsWith('SELECT * FROM email_campaigns WHERE id='))return [[state.campaigns.find(c=>c.id===a[0])].filter(Boolean).map(copy)];
    if(sql.startsWith("SELECT * FROM email_campaigns WHERE status='running'"))return [[state.campaigns.find(c=>c.status==='running'&&c.next_send_at_ms<=a[0])].filter(Boolean).map(copy)];
    if(sql.startsWith("UPDATE email_campaign_recipients SET status='unknown'")){for(const j of state.jobs)if(j.status==='sending'&&j.started_at_ms<a[0])j.status='unknown';return [{affectedRows:1}];}
    if(sql.startsWith('UPDATE email_campaign_recipients r JOIN')){for(const j of state.jobs)if(j.campaign_id===a[0]&&j.status==='pending'&&state.contacts.find(c=>c.id===j.contact_id).status!=='active')j.status='skipped';return [{affectedRows:1}];}
    if(sql.startsWith('SELECT r.*,e.unsubscribe_token')){const j=state.jobs.find(j=>j.campaign_id===a[0]&&j.status==='pending'&&j.next_attempt_at_ms<=a[1]&&state.contacts.find(c=>c.id===j.contact_id).status==='active');return [j?[{...copy(j),unsubscribe_token:state.contacts.find(c=>c.id===j.contact_id).unsubscribe_token}]:[]];}
    if(sql.startsWith('SELECT COUNT(*) AS n FROM email_campaign_recipients'))return [[{n:state.jobs.filter(j=>j.campaign_id===a[0]&&['pending','sending'].includes(j.status)).length}]];
    if(sql.startsWith("UPDATE email_campaign_recipients SET status='sending'")){const j=state.jobs.find(j=>j.id===a[1]);j.status='sending';j.attempts++;j.started_at_ms=a[0];return [{affectedRows:1}];}
    if(sql.startsWith('SELECT e.status AS contact_status'))return [[{contact_status:state.contacts.find(c=>c.id===a[1]).status,campaign_status:state.campaigns.find(c=>c.id===a[0]).status}]];
    if(sql.startsWith('UPDATE email_campaign_recipients SET status=?')){const j=state.jobs.find(j=>j.id===a[4]);Object.assign(j,{status:a[0],sent_at_ms:a[1],next_attempt_at_ms:a[2],last_error:a[3]});return [{affectedRows:1}];}
    if(sql.startsWith('UPDATE email_campaign_settings SET next_send_at_ms=')){state.settings.next_send_at_ms=a[0];if(sql.includes('Daily campaign limit reached'))state.settings.last_error='Daily campaign limit reached';else if(a.length>1)state.settings.last_error=a[1];return [{affectedRows:1}];}
    if(sql.startsWith('UPDATE email_campaign_settings SET halted=1')){state.settings.halted=1;state.settings.last_error=a[0];return [{affectedRows:1}];}
    if(sql.startsWith("UPDATE email_campaigns SET status='paused'")){state.campaigns.find(c=>c.id===a[0]).status='paused';return [{affectedRows:1}];}
    if(sql.startsWith("UPDATE email_campaigns SET status='completed'")){const c=state.campaigns.find(c=>c.id===a[1]);if(!sql.includes('NOT EXISTS')||!state.jobs.some(j=>j.campaign_id===c.id&&['pending','sending'].includes(j.status)))c.status='completed';return [{affectedRows:1}];}
    if(sql.startsWith('UPDATE email_campaigns SET status=?')){Object.assign(state.campaigns.find(c=>c.id===a[3]),{status:a[0],next_send_at_ms:a[1],updated_at_ms:a[2]});return [{affectedRows:1}];}
    if(sql.startsWith('UPDATE email_campaigns SET next_send_at_ms=?')){const c=state.campaigns.find(c=>c.id===a.at(-1));c.next_send_at_ms=a[0];if(a.length>2)c.last_error=a[2];return [{affectedRows:1}];}
    if(sql.startsWith('SELECT id FROM email_contacts WHERE unsubscribe_token='))return [state.contacts.filter(c=>c.unsubscribe_token===a[0]).map(c=>({id:c.id}))];
    if(sql.startsWith("UPDATE email_contacts SET status='unsubscribed'")){state.contacts.find(c=>c.id===a[1]).status='unsubscribed';return [{affectedRows:1}];}
    if(sql.startsWith("UPDATE email_contacts SET status='bounced'")){state.contacts.find(c=>c.id===a[1]).status='bounced';return [{affectedRows:1}];}
    if(sql.startsWith("UPDATE email_campaign_recipients SET status='skipped'")){for(const j of state.jobs)if(j.campaign_id===a[0]&&j.status==='pending')j.status='skipped';return [{affectedRows:1}];}
    throw Error('Unexpected SQL: '+sql);
  }
  const db={execute,getConnection:async()=>({execute,query:async sql=>{if(sql.includes('GET_LOCK')){if(lock)return [[{acquired:0}]];lock=true;return [[{acquired:1}]];}if(sql.includes('RELEASE_LOCK')){lock=false;return [[{}]];}throw Error(sql);},beginTransaction:async()=>{snapshot=copy(state);},commit:async()=>{},rollback:async()=>Object.assign(state,snapshot),release:()=>{}})};
  const transport={sendMail:async message=>{sent.push(message);if(smtpFailure)throw smtpFailure;return {accepted:[message.to]};}};
  const make=()=>createEmailCampaigns({db,transport,from:'Quality Copilot <info@qualitycopilot.ca>',enabled:true,now:()=>stamp.value});
  const service=make();
  const action=(target,body)=>service.route({path:'/api/admin/email'+target,method:'POST',params:new URLSearchParams(),read:async()=>body});
  async function prepare(count=2){
    await action('/contacts/import',{permissionConfirmed:true,source:'test.csv',rows:Array.from({length:count},(_,i)=>({email:'person'+i+'@example.test',name:'Person '+i,company:'Example'}))});
    const t=await action('/templates',{name:'Test',subject:'Hello {{name}}',body:'Welcome {{company}}'});
    return action('/campaigns',{name:'Campaign',templateId:t.id,intervalSeconds:10,permissionConfirmed:true,allMatching:true});
  }
  return {state,sent,service,action,prepare,advance:ms=>{stamp.value+=ms;},restart:make};
}

test('durable drafts do not send; concurrent workers respect interval and send each recipient once',async()=>{
  const f=fixture(),campaign=await f.prepare();
  await f.service.tick();assert.equal(f.sent.length,0);
  await f.action('/campaigns/'+campaign.id,{action:'start',confirmSend:true});
  await Promise.all([f.service.tick(),f.service.tick()]);assert.equal(f.sent.length,1);assert.equal(f.state.jobs[0].status,'sent');
  await f.service.tick();assert.equal(f.sent.length,1);
  f.advance(10000);await f.restart().tick();assert.equal(f.sent.length,2);
  f.advance(10000);await f.service.tick();assert.equal(f.state.campaigns[0].status,'completed');
  assert.equal(new Set(f.sent.map(m=>m.to)).size,2);
});
test('duplicates and imports never reactivate unsubscribed recipients; queue skips opt-outs',async()=>{
  const f=fixture(),campaign=await f.prepare();
  await f.service.unsubscribe(f.state.contacts[0].unsubscribe_token);
  const r=await f.action('/contacts/import',{permissionConfirmed:true,rows:[{email:' PERSON0@example.test '},{email:'new@example.test'},{email:'invalid'}]});
  assert.deepEqual([r.added,r.duplicates,r.invalid],[1,1,1]);assert.equal(f.state.contacts[0].status,'unsubscribed');
  await f.action('/campaigns/'+campaign.id,{action:'start',confirmSend:true});await f.service.tick();
  assert.equal(f.sent.length,1);assert.equal(f.sent[0].to,'person1@example.test');assert.equal(f.state.jobs[0].status,'skipped');
});
test('rolling daily cap defers remaining mail and automatically continues after the window',async()=>{
  const f=fixture({dailyLimit:1}),campaign=await f.prepare();await f.action('/campaigns/'+campaign.id,{action:'start',confirmSend:true});
  await f.service.tick();f.advance(10000);await f.service.tick();assert.equal(f.sent.length,1);assert.equal(f.state.jobs[1].status,'pending');
  f.advance(86400000);await f.service.tick();assert.equal(f.sent.length,2);
});
test('temporary SMTP rejection retries; ambiguous outcome pauses instead of duplicating',async()=>{
  const temporary=fixture({smtpFailure:{code:'EENVELOPE',responseCode:451}}),c=await temporary.prepare(1);await temporary.action('/campaigns/'+c.id,{action:'start',confirmSend:true});
  await temporary.service.tick();assert.equal(temporary.state.jobs[0].status,'pending');temporary.advance(10000);await temporary.service.tick();assert.equal(temporary.sent.length,1);
  temporary.advance(20000);await temporary.service.tick();assert.equal(temporary.sent.length,2);
  const ambiguous=fixture({smtpFailure:{code:'ETIMEDOUT'}}),a=await ambiguous.prepare(1);await ambiguous.action('/campaigns/'+a.id,{action:'start',confirmSend:true});await ambiguous.service.tick();
  assert.equal(ambiguous.state.jobs[0].status,'unknown');assert.equal(ambiguous.state.settings.halted,1);ambiguous.advance(100000);await ambiguous.restart().tick();assert.equal(ambiguous.sent.length,1);
});
test('interrupted sending records become unknown and are not automatically sent again',async()=>{
  const f=fixture(),campaign=await f.prepare(1);await f.action('/campaigns/'+campaign.id,{action:'start',confirmSend:true});
  f.state.jobs[0].status='sending';f.state.jobs[0].started_at_ms=0;
  await f.restart().tick();assert.equal(f.state.jobs[0].status,'unknown');assert.equal(f.sent.length,0);
});
test('pause/cancel preserve progress and imports require an explicit permission confirmation',async()=>{
  const f=fixture();await assert.rejects(f.action('/contacts/import',{rows:[{email:'a@example.test'}]}),{status:400});
  const c=await f.prepare();await f.action('/campaigns/'+c.id,{action:'start',confirmSend:true});await f.action('/campaigns/'+c.id,{action:'pause'});await f.service.tick();assert.equal(f.sent.length,0);
  await f.action('/campaigns/'+c.id,{action:'cancel'});assert.ok(f.state.jobs.every(j=>j.status==='skipped'));
});
