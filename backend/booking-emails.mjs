import {applyAdminPatch} from './booking-update-data.mjs';

const escape=value=>String(value??'Not provided').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
export function quotationSnapshot(details,patch={}) {
  const proposed=applyAdminPatch(details,patch);
  const keys=['service','serviceTitle','bookingType','schedulePending','scheduledDate','date','pricingMode','estimatedBudgetCents','currency','total','contactName','contactPhone','purpose','projectStatus','startTimeframe','additionalComments','notes','projectType','projectTypeOther','projectServices','questionnaire','quotationLineItems'];
  const snapshot=Object.fromEntries(keys.filter(key=>proposed[key]!=null).map(key=>[key,proposed[key]]));
  const property=proposed.property??{};
  snapshot.property=Object.fromEntries(['name','address','structuredAddress','type','size','notes','measurements','pin'].filter(key=>property[key]!=null).map(key=>[key,property[key]]));
  return snapshot;
}
export function bookingEmail({kind,bookingId,number,note,snapshot,referencePhoto,propertyPhoto}) {
  const customer=kind==='quotation',p=snapshot.property??{},m=p.measurements??{};
  const service=snapshot.serviceTitle??({snow:'Snow Removal',lawn:'Lawn Mowing',cleaning:'House Cleaning'})[snapshot.service]??snapshot.service;
  const budget=Number.isSafeInteger(snapshot.estimatedBudgetCents)?'CAD '+(snapshot.estimatedBudgetCents/100).toFixed(2):snapshot.total!=null?'CAD '+Number(snapshot.total).toFixed(2):'Not provided';
  const yard=key=>m[key]?['Included',m[key+'Size']].filter(Boolean).join(' · '):'Not included';
  let rows=[['Request', '#'+bookingId],
    ...(snapshot.quotationLineItems??[]).map((item,index)=>['Service '+(index+1)+' - '+item.name,'CAD '+(item.priceCents/100).toFixed(2)]),['Service',service],['Service arrangement',snapshot.bookingType==='long_term'?'Long-term':'One-time'],
    ['Service date',snapshot.schedulePending?'To be arranged':snapshot.scheduledDate??snapshot.date?.slice(0,10)],[snapshot.quotationLineItems?'Quotation total':'Budget / quoted amount',budget],
    ...(customer?[['Contact name',snapshot.contactName],['Phone',snapshot.contactPhone]]:[]),
    ['Purpose',snapshot.purpose],['Project status',snapshot.projectStatus],['Start timeframe',snapshot.startTimeframe],
    ...(snapshot.projectType?[['Project type',snapshot.projectType==='Other'?snapshot.projectTypeOther:snapshot.projectType]]:[]),
    ...(snapshot.projectServices?[['Requested services',Array.isArray(snapshot.projectServices)?snapshot.projectServices.join(', '):snapshot.projectServices]]:[]),
    ['Property',p.name],['Address',p.address],['Property type',p.type],['Property size',p.size],['Driveway',m.driveway],['Front yard',yard('frontYard')],['Backyard',yard('backyard')],['Walkway',m.walkway],['Property instructions',p.notes],['Job instructions',snapshot.notes],
    ...(p.pin?[['Property pin',p.pin.latitude+', '+p.pin.longitude]]:[]),
    ...(customer?[['Additional comments',snapshot.additionalComments],['Quotation note',note]]:[]),
    ...(customer&&Array.isArray(snapshot.questionnaire?.answers)?snapshot.questionnaire.answers.map(answer=>[answer.label??answer.question??'Project detail',Array.isArray(answer.value)?answer.value.join(', '):answer.value]):[])];
  if(snapshot.quotationLineItems)rows=rows.filter(([label,value])=>!['Service arrangement','Service date','Property','Property type','Property size','Driveway','Front yard','Backyard','Walkway'].includes(label)&&value!=null&&value!=='');
  const heading=customer?'Your quotation is ready':'A job has been assigned to you';
  const guidance=customer?'OPEN THE APP AND APPROVE OR REJECT THIS QUOTATION FROM YOUR CUSTOMER DASHBOARD.':'OPEN THE APP AND ACCEPT OR DECLINE THIS JOB FROM YOUR CONTRACTOR DASHBOARD.';
  const attachments=[];let photos='';
  if(customer)for(const [label,value] of [['Property photo',propertyPhoto],['Reference photo',referencePhoto]]) {
    if(typeof value!=='string'||!value)continue;
    const buffer=Buffer.from(value,'base64');
    if(!buffer.length||buffer.length>2*1024*1024)continue;
    if(!['ffd8ff','89504e'].includes(buffer.subarray(0,3).toString('hex'))&&buffer.subarray(0,4).toString()!=='RIFF')continue;
    const ext=buffer.subarray(0,3).toString('hex')==='ffd8ff'?'jpg':buffer.subarray(0,4).toString()==='RIFF'?'webp':'png';
    const cid='photo-'+attachments.length+'@qualitycopilot';
    attachments.push({filename:label.toLowerCase().replaceAll(' ','-')+'.'+ext,content:buffer,cid,contentType:ext==='jpg'?'image/jpeg':'image/'+ext});
    photos+=`<p><strong>${label}</strong></p><img src="cid:${cid}" alt="${label}" style="max-width:100%;height:auto;border-radius:12px"/>`;
  }
  const subject=customer?`Your Quality Copilot quotation · Request #${bookingId}`:`New job assignment · Request #${bookingId}`;
  const text=[heading,customer?'Quotation '+number:null,...rows.map(([label,value])=>label+': '+(value==null||value===''?'Not provided':value)),guidance,attachments.length?'Photos are attached.':null].filter(Boolean).join('\n\n');
  const html=`<!doctype html><html><body style="margin:0;background:#F5F7F4;color:#101710;font-family:Arial,sans-serif"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td style="padding:24px 12px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;margin:auto;background:white;border:1px solid #DCE5D9;border-radius:16px"><tr><td style="padding:28px"><p style="color:#2B6418;font-weight:bold">Quality Copilot</p><h1 style="font-size:24px;line-height:1.3">${heading}</h1>${customer?`<p style="background:#FFF5CF;padding:12px;border-radius:8px">Quotation ${escape(number)}</p>`:''}<table width="100%" cellspacing="0" cellpadding="0">${rows.map(([label,value])=>`<tr><td style="padding:12px 0;border-bottom:1px solid #E8EEE5;vertical-align:top"><strong>${escape(label)}</strong><br/><span style="line-height:1.7;overflow-wrap:anywhere">${escape(value===''?null:value).replaceAll('\n','<br/>')}</span></td></tr>`).join('')}</table>${photos}<p style="font-size:22px;font-weight:bold;line-height:1.5;margin-top:28px;padding:20px;background:#F0F8E9;border-radius:12px">${guidance}</p></td></tr></table></td></tr></table></body></html>`;
  return {subject,text,html,attachments};
}

export function createBookingMailer(transport,from,adminEmail='info@qualitycopilot.ca') {
  const send=async(email,content)=>{
    const result=await transport.sendMail({from,to:email,...content});
    if(result?.rejected?.length||Array.isArray(result?.accepted)&&!result.accepted.length)throw new Error('Email recipient rejected.');
  };
  return {
    quotation:(email,data)=>send(email,bookingEmail({kind:'quotation',...data})),
    assignment:(email,data)=>send(email,bookingEmail({kind:'assignment',...data})),
    decision:({bookingId,service,kind,decision,number,customer,contractor,snapshot})=>{
      const title=`${kind==='quotation'?'Quotation '+(number??''):'Job assignment'} ${decision} - ${service} - Request #${bookingId}`;
      const actor=kind==='quotation'?'The customer':'The contractor';
      const summary=`${actor} ${decision} this ${kind==='quotation'?'quotation':'job assignment'}.`;
      const guidance='OPEN THE ADMIN PANEL TO REVIEW THIS SERVICE REQUEST.';
      const rows=[...(customer?[['Customer',customer.name],['Customer email',customer.email],['Customer phone',customer.phone]]:[]),...(contractor?[['Contractor',contractor.name],['Contractor email',contractor.email],['Contractor phone',contractor.phone]]:[]),...(snapshot?[['Project address',snapshot.property?.address],['Project purpose',snapshot.purpose],['Quoted total',snapshot.estimatedBudgetCents!=null?'CAD '+(snapshot.estimatedBudgetCents/100).toFixed(2):'Not provided'],...(snapshot.quotationLineItems??[]).map(item=>[item.name,'CAD '+(item.priceCents/100).toFixed(2)])]:[])];
      return send(adminEmail,{subject:title,text:[title,summary,...rows.map(([label,value])=>label+': '+(value??'Not provided')),guidance].join('\n\n'),html:`<h1>${escape(title)}</h1><p>${escape(summary)}</p>${rows.map(([label,value])=>`<p><strong>${escape(label)}</strong><br/>${escape(value)}</p>`).join('')}<p>${guidance}</p>`});
    },
  };
}
