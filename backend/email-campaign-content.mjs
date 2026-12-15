import {domainToASCII} from 'node:url';
const fail=message=>{throw Object.assign(Error(message),{status:400});};
export function normalizeEmail(value){
  if(typeof value!=='string')return null;
  const raw=value.trim().toLowerCase(),parts=raw.split('@');
  if(parts.length!==2||parts[0].length>64||!parts[0]||! /^[a-z0-9.!#$%&'*+\-/=?^_`{|}~]+$/.test(parts[0])||parts[0].startsWith('.')||parts[0].endsWith('.')||parts[0].includes('..'))return null;
  const domain=domainToASCII(parts[1]);
  if(!domain||! /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain))return null;
  const email=parts[0]+'@'+domain;
  return email.length<=254?email:null;
}
export function boundedText(value,label,max,required=false){
  if(typeof value!=='string'||value.length>max||(required&&!value.trim())||value.includes('\0'))fail('Check '+label+'.');
  return value.trim();
}
export function importRows(rows){
  if(!Array.isArray(rows)||!rows.length||rows.length>20000)fail('Import between 1 and 20,000 rows at a time.');
  const unique=new Map(),invalid=[];let fileDuplicates=0;
  rows.forEach((row,i)=>{
    const email=normalizeEmail(row?.email);
    if(!email){if(invalid.length<10)invalid.push({row:i+1,email:String(row?.email??'').slice(0,100)});return;}
    if(unique.has(email)){fileDuplicates++;return;}
    const name=typeof row.name==='string'?row.name.trim().replace(/[\r\n]+/g,' ').slice(0,160):'';
    const company=typeof row.company==='string'?row.company.trim().replace(/[\r\n]+/g,' ').slice(0,160):'';
    unique.set(email,{email,name,company});
  });
  return {rows:[...unique.values()],fileDuplicates,invalidCount:rows.length-unique.size-fileDuplicates,invalid};
}
export function validateTemplate(input){
  const name=boundedText(input.name,'template name',120,true),subject=boundedText(input.subject,'subject',200,true),body=boundedText(input.body,'body',50000,true);
  if(/[\r\n]/.test(subject))fail('Subject must be a single line.');
  for(const match of (subject+' '+body).matchAll(/{{\s*([^{}]+?)\s*}}/g))if(!['name','email','company'].includes(match[1]))fail('Supported placeholders: {{name}}, {{email}}, {{company}}.');
  return {name,subject,body};
}
const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const personalize=(value,contact)=>value.replace(/{{\s*(name|email|company)\s*}}/g,(_,key)=>String(contact[key]??'').replace(/[\r\n]+/g,' '));
export function campaignMessage(campaign,contact,settings,{from,publicBase}){
  const unsubscribe=publicBase.replace(/\/$/,'')+'/email/unsubscribe/'+contact.unsubscribe_token;
  const subject=personalize(campaign.subject,contact),body=personalize(campaign.body,contact);
  const footer=[settings.business_name,settings.postal_address,'Unsubscribe: '+unsubscribe].join('\n');
  return {
    from,to:contact.email,replyTo:settings.reply_to,subject,
    text:body+'\n\n—\n'+footer,
    html:'<!doctype html><html><body><div style="font-family:Arial,sans-serif;line-height:1.65;max-width:640px;margin:auto"><div style="white-space:pre-wrap">'+escape(body)+'</div><hr><p style="font-size:12px;color:#666">'+escape(settings.business_name)+'<br>'+escape(settings.postal_address)+'<br><a href="'+escape(unsubscribe)+'">Unsubscribe from these emails</a></p></div></body></html>',
    messageId:'<qc-'+campaign.id+'-'+contact.id+'@qualitycopilot.ca>',
    headers:{'List-Unsubscribe':'<'+unsubscribe+'>','List-Unsubscribe-Post':'List-Unsubscribe=One-Click'},
    disableFileAccess:true,disableUrlAccess:true,
  };
}
export function classifyMailError(error,attempts){
  const code=String(error?.code??'UNKNOWN').replace(/[^A-Z0-9_]/g,'').slice(0,30),response=Number(error?.responseCode)||0;
  if(code==='EAUTH')return {status:'pending',halt:true,error:'SMTP authentication failed. Fix the SMTP configuration and resume sending.'};
  if(['ECONNECTION','EDNS','ETLS'].includes(code)||(code==='ESOCKET'&&error?.command==='CONN'))return {status:'pending',halt:true,error:'Could not establish the SMTP connection. Check the backend mail configuration and resume sending.'};
  if(response>=400&&/rate.*limit|daily.*limit|quota|too many.*(mail|message)|sending limit|limit exceeded/i.test(error?.response??'')){
    const cooldown=/daily|24.?hour/i.test(error.response)?86400000:3600000;
    return {status:'pending',retry:true,cooldown,error:'Provider sending limit reached. Queue will wait before trying again.'};
  }
  if(response>=400&&/5\.7\.\d|spf|dkim|dmarc|relay (access )?denied|sender.*(blocked|not permitted)/i.test(error?.response??''))return {status:'pending',halt:true,error:'SMTP rejected the sender or message policy. Review domain authentication and provider permissions before resuming.'};
  if(response>=400&&response<500&&attempts<3)return {status:'pending',retry:true,error:'Temporary SMTP rejection ('+response+'); retry scheduled.'};
  if(response>=500||response>=400)return {status:'failed',bounce:/5\.1\.[12]|user unknown|no such (user|mailbox)|mailbox.*(not found|unavailable)/i.test(error?.response??''),error:'SMTP rejected this message ('+response+').'};
  return {status:'unknown',halt:true,error:'Delivery outcome unknown ('+code+'). Sending paused for review; this recipient is not retried automatically.'};
}
