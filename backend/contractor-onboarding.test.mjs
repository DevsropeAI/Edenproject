import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createContractorOnboarding,validateContractorProfile} from './contractor-onboarding.mjs';
import {agreementDraft,agreementHash,agreementHtml} from './contractor-agreement-template.mjs';
import {createAgreementMailer} from './contractor-agreement-mail.mjs';
import {createApi} from './server.mjs';
const contractorId='a'.repeat(64),otherId='b'.repeat(64),id='11111111-1111-4111-8111-111111111111';
const valid={kind:'company',businessName:'Example Works',industry:'Construction',mainWork:'Repairs',people:3,professionalCategory:'Remodeler',businessDescription:'Example business description',address:'1 Example Street',country:'CA',areas:[{city:'Example City',state:'Ontario',countryCode:'CA'}]};
const snapshot={template:agreementDraft,profile:{businessName:'Example Works',contactName:'Example Signer'}};
function fixture({mailError=false,enabled=true}={}){
 let row={id,contractor_id:contractorId,status:'sent',version:1,snapshot,content_hash:agreementHash(snapshot),signature:null,email:'contractor@example.test'};let emails=[];
 const first=async(sql,...args)=>{
  if(sql.startsWith('SELECT a.*'))return {...row};
  if(sql.startsWith('SELECT * FROM contractor_agreements'))return args.length===1||args[1]===contractorId?{...row}:null;
  throw Error('Unexpected read '+sql);
 };
 const run=async(sql,...args)=>{
  if(sql.startsWith('UPDATE contractor_agreements SET signature')){if(row.status!=='sent')return {affectedRows:0};row.signature=JSON.parse(args[0]);row.status='signed';return {affectedRows:1};}
  if(sql.includes('signed_email_status')){row.signed_email_status=args[0];return {affectedRows:1};}
  if(sql.includes('email_status')){row.email_status=args[0];return {affectedRows:1};}
  throw Error('Unexpected write '+sql);
 };
 const api=createContractorOnboarding({db:{},first,run,enabled,image:()=>{throw Error('Unexpected image');},sendAgreement:async payload=>{if(mailError)throw Object.assign(Error('Not delivered'),{code:'TEST_FAILURE'});emails.push(payload);}});
 const route=(user,path,body,method='POST')=>api.route({path,method,user,read:async()=>body});
 return {route,get row(){return row;},emails};
}
test('expanded profile validates company fields, countries, cities and URLs; individual industry is optional',()=>{
 assert.equal(validateContractorProfile(valid).areas[0].country,'Canada');
 assert.equal(validateContractorProfile({...valid,kind:'individual',industry:'',mainWork:'',people:''}).people,null);
 for(const patch of [{industry:''},{people:0},{people:'invalid'},{country:'??'},{areas:[]},{website:'javascript:alert(1)'},{areas:[{city:'',state:'',countryCode:'CA'}]}])assert.throws(()=>validateContractorProfile({...valid,...patch}),{status:400});
});
test('business questionnaire validates and retains answers without breaking legacy registration',()=>{
  const questionnaire={
    projectPurpose:'Client projects',
    annualRevenue:'Prefer not to say',
    employeeRange:'2-10',
    nextProjectTiming:'Within the next month',
    currentTools:['Pen and paper or spreadsheets']
  };
  assert.deepEqual(validateContractorProfile({...valid,questionnaire}).questionnaire,questionnaire);
  assert.equal(validateContractorProfile(valid).questionnaire,undefined);
  for(const patch of [
    {projectPurpose:'invalid'},
    {annualRevenue:''},
    {employeeRange:'invalid'},
    {nextProjectTiming:''},
    {currentTools:[]},
    {currentTools:['invalid']},
    {currentTools:['No tools currently','Accounting software']}
  ]){
    assert.throws(()=>validateContractorProfile({...valid,questionnaire:{...questionnaire,...patch}}),{status:400});
  }
});
test('sub-services must belong to selected main services before profile data is written',async()=>{
 const api=createContractorOnboarding({db:{},run(){},first(){},enabled:true,image:value=>value});
 let writes=0;
 const tx=async sql=>{if(sql.startsWith('SELECT service'))return [{service:'Snow Removal'}];if(sql.startsWith('SELECT id'))return [{id:'snow'}];if(sql.startsWith('SELECT service_id'))return [{service_id:'lawn'}];writes++;return {};};
 await assert.rejects(api.saveRegistration(tx,contractorId,{profile:valid,subserviceIds:[1],documents:{}},[]),{status:400});assert.equal(writes,0);
});
test('customer and other contractor cannot fetch or sign an agreement',async()=>{
 const f=fixture();const path='/api/contractor-onboarding/agreements/'+id;
 await assert.rejects(f.route({id:contractorId,role:'customer'},path,{},'GET'),{status:403});
 await assert.rejects(f.route({id:otherId,role:'contractor'},path,{},'GET'),{status:404});
 await assert.rejects(f.route({id:otherId,role:'contractor'},path+'/sign',{}),{status:404});assert.equal(f.row.status,'sent');
});
test('signature requires explicit consent, signer and the exact document version',async()=>{
 const f=fixture(),path='/api/contractor-onboarding/agreements/'+id+'/sign',user={id:contractorId,role:'contractor'};
 for(const body of [{name:'Example Signer',consent:false,contentHash:f.row.content_hash},{name:'E',consent:true,contentHash:f.row.content_hash},{name:'Example Signer',consent:true,contentHash:'old'}])await assert.rejects(f.route(user,path,body),{status:400});
 const result=await f.route(user,path,{name:'Example Signer',consent:true,contentHash:f.row.content_hash});
 assert.equal(result.signed,true);assert.equal(result.emailStatus,'sent');assert.equal(f.row.status,'signed');assert.equal(f.row.signature.documentHash,agreementHash(snapshot));assert.equal(f.emails.length,1);assert.equal(f.emails[0].signed,true);
 await f.route(user,path,{});assert.equal(f.emails.length,1,'Repeated signing is idempotent');
});
test('mail failure never loses a recorded signature',async()=>{
 const f=fixture({mailError:true});const result=await f.route({id:contractorId,role:'contractor'},'/api/contractor-onboarding/agreements/'+id+'/sign',{name:'Example Signer',consent:true,contentHash:f.row.content_hash});
 assert.equal(result.emailStatus,'failed');assert.equal(f.row.status,'signed');assert.equal(f.row.signed_email_status,'failed');
});
test('admin can record a reviewed signed PDF received by email; contractors cannot record it',async()=>{
 const f=fixture(),path='/api/admin/contractor-onboarding/agreements/'+id+'/record-email-signature';
 await assert.rejects(f.route({role:'admin'},path,{name:'Example Signer',file:Buffer.from('%PDF-1.7\nexample').toString('base64'),reviewed:false}),{status:400});
 await f.route({role:'admin'},path,{name:'Example Signer',file:Buffer.from('%PDF-1.7\nexample').toString('base64'),reviewed:true});
 assert.equal(f.row.signature.type,'email-return');assert.equal(f.row.status,'signed');
 const other=fixture();await assert.rejects(other.route({id:contractorId,role:'contractor'},path.replace('/admin',''),{}),{status:404});
});
test('migration availability fails clearly without affecting existing account paths',async()=>{
 await assert.rejects(fixture({enabled:false}).route({role:'contractor',id:contractorId},'/api/contractor-onboarding',{},'GET'),{status:503});
});
test('agreement HTML escapes profile text and retains draft wording and proposed term',()=>{
 const html=agreementHtml({id,version:1,snapshot:{...snapshot,profile:{businessName:'<script>unsafe</script>'}},content_hash:'example'});
 assert.ok(!html.includes('<script>'));assert.match(html,/&lt;script&gt;/);assert.match(html,/12 months/);assert.match(html,/DRAFT/);assert.doesNotMatch(html,/password|bank account/i);
});
test('agreement email recipients and attachments distinguish invitation and signed return',async()=>{
 const messages=[];const send=createAgreementMailer({sendMail:async payload=>{messages.push(payload);return {accepted:[payload.to]};}},'Quality Copilot <info@example.test>','info@example.test');
 const agreement={id,version:1,snapshot,content_hash:agreementHash(snapshot)};await send({email:'contractor@example.test',signed:false,agreement,html:'draft'});
 await send({email:'contractor@example.test',signed:true,agreement:{...agreement,signature:{file:Buffer.from('%PDF-example').toString('base64'),contentType:'application/pdf'}},html:'signed draft'});
 assert.equal(messages[0].to,'contractor@example.test');assert.equal(messages[1].to,'info@example.test');assert.equal(messages[1].attachments.length,2);
 assert.equal(messages[0].attachments[0].contentType,'application/pdf');
 assert.equal(messages[1].attachments[0].contentType,'application/pdf');
 assert.equal(messages[0].attachments[0].content.subarray(0,5).toString(),'%PDF-');
 assert.equal(messages[1].attachments[0].content.subarray(0,5).toString(),'%PDF-');
 assert.match(messages[0].attachments[0].content.subarray(-40).toString(),/%%EOF/);
 assert.match(messages[0].attachments[0].filename,/\.pdf$/);assert.match(messages[0].text,/OPEN QUALITY COPILOT/);
});
test('admin onboarding endpoints require the existing admin authentication',async()=>{
 const api=createApi({db:{execute:()=>assert.fail('Unauthenticated request must not query data')},adminKey:'example-admin',contractorOnboarding:true});
 const result=await new Promise(resolve=>api.emit('request',{method:'GET',url:'/api/admin/contractor-onboarding/'+contractorId,headers:{},socket:{remoteAddress:'127.0.0.1'}},{setHeader(){},writeHead(status){this.status=status;return this;},end(){resolve(this.status);}}));
 assert.equal(result,401);
});

test('admin registration saves the profile, selected sub-services and optional documents atomically',async()=>{
 const {Readable}=await import('node:stream');
 let savedProfile,selected=[],documents=[],account,committed=false;
 const catalog=[{id:'snow',title:'Snow Removal'}];
 const connection={beginTransaction:async()=>{},commit:async()=>{committed=true;},rollback:async()=>assert.fail('Valid registration should commit'),release(){},execute:async(sql,args)=>{
  if(sql.includes('INSERT INTO users')){account={id:args[0],password:args[2],service:args[9]};return [{affectedRows:1}];}
  if(sql.startsWith('SELECT service FROM users'))return [[{service:account.service}]];
  if(sql.startsWith('SELECT id FROM services WHERE title'))return [[{id:'snow'}]];
  if(sql.startsWith('SELECT service_id FROM contractor_subservices'))return [[{service_id:'snow'}]];
  if(sql.startsWith('INSERT INTO contractor_profiles')){savedProfile=JSON.parse(args[1]);return [{affectedRows:1}];}
  if(sql.startsWith('INSERT INTO contractor_subservice_selections')){selected.push(args[1]);return [{affectedRows:1}];}
  if(sql.startsWith('INSERT INTO account_images')){documents.push(args[1]);return [{affectedRows:1}];}
  if(sql.startsWith('INSERT INTO preferences'))return [{affectedRows:1}];
  assert.fail(sql);
 }};
 const api=createApi({db:{execute:async sql=>{if(sql.includes('FROM services'))return [catalog];assert.fail(sql);},getConnection:async()=>connection},adminKey:'example-admin',servicesPricing:true,contractorOnboarding:true});
 const body={name:'Example Signer',email:'example@example.test',phone:'+1 202 555 0147',password:'invented-password',service:'Snow Removal',area:'Example City',workPin:{latitude:40,longitude:-75},profile:valid,subserviceIds:[1],documents:{}};
 const req=Readable.from([Buffer.from(JSON.stringify(body))]);Object.assign(req,{method:'POST',url:'/api/admin/contractors',headers:{authorization:'Bearer example-admin'},socket:{remoteAddress:'127.0.0.1'}});
 const result=await new Promise(resolve=>api.emit('request',req,{setHeader(){},writeHead(status){this.status=status;return this;},end(value){resolve({status:this.status,body:JSON.parse(value)});}}));
 assert.equal(result.status,200);assert.equal(result.body.id,account.id);assert.notEqual(account.password,body.password);assert.equal(savedProfile.businessName,valid.businessName);assert.deepEqual(selected,[1]);assert.deepEqual(documents,[]);assert.equal(committed,true);
});
