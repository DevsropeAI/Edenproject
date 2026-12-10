import {randomUUID} from 'node:crypto';
import {contractorCountries} from './contractor-countries.mjs';
import {agreementForReview,agreementHash,agreementHtml} from './contractor-agreement-template.mjs';
const parse=value=>typeof value==='string'?JSON.parse(value):value;
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
const kinds=new Set(['profile','identification','insurance','license','reference']);
export function validateContractorProfile(input){
  if(!input||!['individual','company'].includes(input.kind))fail(400,'Choose individual or company.');
  const result={kind:input.kind};
  for(const [key,max,required] of [['businessName',160,true],['professionalCategory',120,true],['businessDescription',3000,true],['industry',150,input.kind==='company'],['mainWork',2000,input.kind==='company'],['currentProject',1000,false],['nextProject',1000,false],['address',500,true]]){
    const value=input[key]??'';
    if(typeof value!=='string'||value.length>max||(required&&!value.trim()))fail(400,'Check '+key+'.');result[key]=value.trim();
  }
  if(!contractorCountries.some(country=>country.code===input.country))fail(400,'Choose a country.');result.country=input.country;
  if(input.people!=null&&typeof input.people!=='string'&&typeof input.people!=='number')fail(400,'Enter a valid company size.');
  const people=input.people==null||input.people===''?null:Number(input.people);
  if((input.kind==='company'||people!==null)&&(!Number.isSafeInteger(people)||people<1||people>1000000))fail(400,'Enter the number of people in the company.');result.people=people;
  for(const key of ['website','facebook','instagram','linkedin','otherSocial']){
    const value=input[key]??'';if(typeof value!=='string'||value.length>500)fail(400,'Check '+key+'.');
    if(value){let url;try{url=new URL(value);}catch{fail(400,'Enter a full website URL beginning with https://.');}if(!['http:','https:'].includes(url.protocol)||url.username||url.password)fail(400,'Enter a valid website URL.');}
    result[key]=value.trim();
  }
  if(!Array.isArray(input.areas)||!input.areas.length||input.areas.length>50)fail(400,'Choose at least one service city.');
  result.areas=input.areas.map(area=>{
    if(!area||!contractorCountries.some(country=>country.code===area.countryCode)||typeof area.city!=='string'||!area.city.trim()||area.city.length>150||typeof area.state!=='string'||area.state.length>150)fail(400,'Check the service city and country.');
    return {city:area.city.trim(),state:area.state.trim(),countryCode:area.countryCode,country:contractorCountries.find(country=>country.code===area.countryCode).name};
  });
  if(input.questionnaire!==undefined){
    const q=input.questionnaire;
    if(!q||typeof q!=='object'||Array.isArray(q))fail(400,'Check the business questionnaire.');
    if(!result.industry)fail(400,'Choose the main industry.');
    const choices={
      projectPurpose:['Client projects','Personal projects'],
      annualRevenue:['<$500K','$500K - $2M','$2M - $5M','$5M - $25M','$25M - $100M','$100M+','Prefer not to say'],
      employeeRange:['Just me','2-10','11-50','51-200','201+'],
      nextProjectTiming:['Within the next week','Within the next month','Within the next 6 months','Unsure / No plan']
    };
    const questionnaire={};
    for(const [key,options] of Object.entries(choices)){
      if(!options.includes(q[key]))fail(400,'Check '+key+'.');
      questionnaire[key]=q[key];
    }
    const tools=['Pen and paper or spreadsheets','Project management software','Accounting software','CRM or scheduling software','Other software','No tools currently'];
    if(!Array.isArray(q.currentTools)||!q.currentTools.length||q.currentTools.length>tools.length||q.currentTools.some(value=>!tools.includes(value))||new Set(q.currentTools).size!==q.currentTools.length||(q.currentTools.includes('No tools currently')&&q.currentTools.length>1))fail(400,'Check current tools.');
    questionnaire.currentTools=[...q.currentTools];
    result.questionnaire=questionnaire;
  }
  return result;
}
export function createContractorOnboarding({db,run,first,image,enabled,sendAgreement}){
  const ready=()=>{if(!enabled)fail(503,'Contractor onboarding is awaiting migration 009.');};
  async function prepare(body){
    ready();const profile=validateContractorProfile(body.profile);
    if(!Array.isArray(body.subserviceIds)||body.subserviceIds.length>200||body.subserviceIds.some(id=>!Number.isSafeInteger(id)||id<1)||new Set(body.subserviceIds).size!==body.subserviceIds.length)fail(400,'Choose valid sub-services.');
    const docs={};for(const [kind,value] of Object.entries(body.documents??{})){if(!kinds.has(kind))fail(400,'Unknown document type.');const data=image(value);if(data)docs[kind]=data;}
    return {profile,subserviceIds:body.subserviceIds,documents:docs};
  }
  async function saveRegistration(tx,userId,prepared,serviceIds){
    const [primary]=await tx('SELECT service FROM users WHERE id=?',userId);
    const parents=await tx('SELECT id FROM services WHERE title=?',primary.service);
    const allowed=new Set([...serviceIds,...parents.map(row=>row.id)]);
    for(const id of prepared.subserviceIds){const [sub]=await tx('SELECT service_id FROM contractor_subservices WHERE id=? AND active=1',id);if(!sub||!allowed.has(sub.service_id))fail(400,'A sub-service does not belong to the selected main services.');}
    await tx('INSERT INTO contractor_profiles (user_id,details) VALUES (?,?)',userId,JSON.stringify(prepared.profile));
    for(const id of prepared.subserviceIds)await tx('INSERT INTO contractor_subservice_selections (user_id,subservice_id) VALUES (?,?)',userId,id);
    for(const [kind,data] of Object.entries(prepared.documents))await tx('INSERT INTO account_images (user_id,kind,data) VALUES (?,?,?)',userId,kind,data);
  }
  async function profile(userId){
    const user=await first('SELECT id,name,email,phone,service,area FROM users WHERE id=? AND contractor=1',userId);
    if(!user)fail(404,'Contractor unavailable.');
    const row=await first('SELECT details,version FROM contractor_profiles WHERE user_id=?',userId);
    const subservices=await run('SELECT s.id,s.name,s.service_id FROM contractor_subservice_selections c JOIN contractor_subservices s ON s.id=c.subservice_id WHERE c.user_id=?',userId);
    const services=await run('SELECT s.id,s.title FROM contractor_services c JOIN services s ON s.id=c.service_id WHERE c.user_id=?',userId);
    const documents=await run('SELECT kind FROM account_images WHERE user_id=?',userId);
    const agreements=await run('SELECT * FROM contractor_agreements WHERE contractor_id=? ORDER BY version DESC',userId);
    return {user,profile:row?parse(row.details):null,version:row?.version??0,services,subservices,documents:documents.map(row=>row.kind),agreements:agreements.map(row=>({...row,snapshot:parse(row.snapshot),signature:row.signature?parse(row.signature):null}))};
  }
  async function deliver(id,signed=false){
    const row=await first('SELECT a.*,u.email FROM contractor_agreements a JOIN users u ON u.id=a.contractor_id WHERE a.id=?',id);
    if(!row||!['sent','signed'].includes(row.status))fail(409,'This agreement is not ready to email.');
    let status=sendAgreement?'sent':'unavailable';
    try{if(sendAgreement)await sendAgreement({email:row.email,signed,agreement:row,html:agreementHtml(row)});}catch(error){status='failed';console.warn('[Quality Copilot Mail] agreement failed',{agreementId:id,code:error.code??'SEND_FAILED'});}
    await run('UPDATE contractor_agreements SET '+(signed?'signed_email_status':'email_status')+'=? WHERE id=?',status,id);
    return {emailStatus:status};
  }
  async function draft(userId){
    const data=await profile(userId);if(!data.profile)fail(409,'Complete the contractor business profile first.');
    const c=await db.getConnection();let id;
    try{
      await c.beginTransaction();await c.execute('SELECT id FROM users WHERE id=? FOR UPDATE',[userId]);
      const [[latest]]=await c.execute('SELECT COALESCE(MAX(version),0) AS n FROM contractor_agreements WHERE contractor_id=?',[userId]);
      const agreementProfile={...data.profile};
      delete agreementProfile.questionnaire;
      id=randomUUID();const snapshot={template:agreementForReview,profile:{...agreementProfile,contactName:data.user.name,email:data.user.email,phone:data.user.phone,primaryService:data.user.service,additionalServices:data.services.map(row=>row.title),subservices:data.subservices.map(row=>row.name)},createdAt:new Date().toISOString()};
      await c.execute('INSERT INTO contractor_agreements (id,contractor_id,version,snapshot,content_hash) VALUES (?,?,?,?,?)',[id,userId,Number(latest.n)+1,JSON.stringify(snapshot),agreementHash(snapshot)]);
      await c.commit();return {id,status:'draft'};
    }catch(error){await c.rollback();throw error;}finally{c.release();}
  }
  async function route({path,method,user,read}){
    const admin=path.startsWith('/api/admin/');const base=admin?'/api/admin':'/api';
    if(!path.startsWith(base+'/contractor-onboarding')&&!path.startsWith('/api/admin/contractor-subservices'))return;
    ready();if(!admin&&user?.role!=='contractor')fail(403,'Contractor access required.');
    const sub=/^\/api\/admin\/contractor-subservices(?:\/(\d+))?$/.exec(path);
    if(sub){
      if(method==='GET')return run('SELECT * FROM contractor_subservices ORDER BY service_id,name');
      if(method!=='POST')fail(405,'Method not allowed.');
      const body=await read();if(typeof body.name!=='string'||!body.name.trim()||body.name.length>120||typeof body.serviceId!=='string'||typeof body.active!=='boolean')fail(400,'Choose a main service, name and status.');
      if(!await first('SELECT id FROM services WHERE id=?',body.serviceId))fail(400,'Main service unavailable.');
      if(sub[1])await run('UPDATE contractor_subservices SET service_id=?,name=?,active=? WHERE id=?',body.serviceId,body.name.trim(),body.active,Number(sub[1]));
      else await run('INSERT INTO contractor_subservices (service_id,name,active) VALUES (?,?,?)',body.serviceId,body.name.trim(),body.active);
      return {saved:true};
    }
    const own=/^\/api\/contractor-onboarding(?:\/documents\/(profile|identification|insurance|license|reference))?$/.exec(path);
    if(own){
      if(!own[1]&&method==='GET')return profile(user.id);
      if(own[1]&&method==='POST'){
        const data=image((await read()).image);if(!data)fail(400,'Choose an image.');
        await run('INSERT INTO account_images (user_id,kind,data) VALUES (?,?,?) ON DUPLICATE KEY UPDATE data=?',user.id,own[1],data,data);
        if(['identification','insurance','license'].includes(own[1]))await run('DELETE FROM contractor_reviews WHERE user_id=?',user.id);
        return {saved:true};
      }
    }
    const target=/^\/api\/admin\/contractor-onboarding\/([a-f0-9]{64})(?:\/(draft))?$/.exec(path);
    if(target){if(method==='GET')return profile(target[1]);if(method==='POST'&&target[2])return draft(target[1]);}
    const agreement=/^\/api\/(?:admin\/)?contractor-onboarding\/agreements\/([a-f0-9-]{36})(?:\/(send|sign|email|record-email-signature))?$/.exec(path);
    if(agreement){
      const row=await first('SELECT * FROM contractor_agreements WHERE id=?'+(admin?'':' AND contractor_id=?'),agreement[1],...admin?[]:[user.id]);
      if(!row)fail(404,'Agreement unavailable.');
      if(method==='GET')return {...row,snapshot:parse(row.snapshot),signature:row.signature?parse(row.signature):null,html:agreementHtml(row)};
      if(method==='POST'&&admin&&agreement[2]==='send'){
        if(!['draft','sent'].includes(row.status))fail(409,'This agreement cannot be sent.');
        await run("UPDATE contractor_agreements SET status='sent',sent_at=COALESCE(sent_at,NOW(6)) WHERE id=? AND status IN ('draft','sent')",row.id);
        return deliver(row.id);
      }
      if(method==='POST'&&admin&&agreement[2]==='email')return deliver(row.id,row.status==='signed');
      if(method==='POST'&&admin&&agreement[2]==='record-email-signature'){
        if(row.status!=='sent')fail(409,'Only an issued, unsigned draft can receive a signed return.');
        const body=await read();
        if(body.reviewed!==true||typeof body.name!=='string'||body.name.trim().length<2||body.name.length>100||typeof body.file!=='string'||body.file.length>7_000_000||!/^[A-Za-z0-9+/]+={0,2}$/.test(body.file))fail(400,'Review the returned document, enter the signer name and choose a signed PDF or image under 5 MB.');
        const bytes=Buffer.from(body.file,'base64');if(bytes.length>5*1024*1024||bytes.length<8)fail(400,'Choose a signed PDF or image under 5 MB.');
        const pdf=bytes.subarray(0,5).toString()==='%PDF-';
        if(!pdf)image(body.file);
        const signature={name:body.name.trim(),signedAt:new Date().toISOString(),documentHash:row.content_hash,type:'email-return',recordedBy:'admin',file:body.file,contentType:pdf?'application/pdf':'image/'+(bytes[0]===0xff?'jpeg':bytes[0]===0x89?'png':'webp'),reviewed:true};
        const updated=await run("UPDATE contractor_agreements SET signature=?,signed_at=NOW(6),status='signed' WHERE id=? AND status='sent'",JSON.stringify(signature),row.id);
        if(!updated.affectedRows)fail(409,'This agreement has already changed. Refresh before recording a return.');
        return {signed:true,...await deliver(row.id,true)};
      }
      if(method==='POST'&&!admin&&agreement[2]==='sign'){
        if(row.status==='signed')return {signed:true};
        if(row.status!=='sent')fail(409,'This agreement has not been issued.');
        const body=await read();if(body.consent!==true||typeof body.name!=='string'||body.name.trim().length<2||body.name.length>100||body.contentHash!==row.content_hash)fail(400,'Enter your full name, confirm consent and review the current document.');
        const signature={name:body.name.trim(),signedAt:new Date().toISOString(),contractorId:user.id,documentHash:row.content_hash,type:'typed',consent:true};
        const result=await run("UPDATE contractor_agreements SET signature=?,signed_at=NOW(6),status='signed' WHERE id=? AND contractor_id=? AND status='sent' AND content_hash=?",JSON.stringify(signature),row.id,user.id,row.content_hash);
        if(!result.affectedRows)fail(409,'The agreement changed. Refresh before signing.');
        return {signed:true,...await deliver(row.id,true)};
      }
    }
    fail(404,'Onboarding endpoint unavailable.');
  }
  return {prepare,saveRegistration,route,profile,draft};
}
