import {createHash} from 'node:crypto';
export const agreementDraft={version:'draft-1',title:'Quality Copilot Contractor Services Agreement — DRAFT',isPlaceholder:true,termMonths:12,sections:[
  {heading:'Draft status',text:'This is a draft template for review. Commercial amounts, insurance limits, governing law and any applicable exceptions have not been supplied. Review and finalize these terms before using this document as a final contract.'},
  {heading:'Parties and profile',text:'Quality Copilot and the contractor identified in the profile below propose to work together on services separately assigned and accepted through Quality Copilot. The contractor confirms that the supplied business and contact information is accurate.'},
  {heading:'Term and cancellation — proposed',text:'The proposed term is 12 months from the agreement issue date. No ordinary early cancellation is proposed during that term. Required exceptions, breach remedies and any mandatory rights must be confirmed in the final agreement; this draft does not define a cancellation fee.'},
  {heading:'Scope and job acceptance',text:'Main services, selected sub-services and service areas are listed in the profile snapshot. Each job’s scope, schedule and price are agreed separately through the existing job and quotation process. This draft does not guarantee a minimum number of assignments.'},
  {heading:'Professional responsibilities',text:'The contractor is responsible for performing accepted work with reasonable care, communicating progress, providing required work photos, respecting customer property and maintaining qualifications needed for the agreed work.'},
  {heading:'Licences and insurance',text:'The contractor must provide applicable identity, licence and insurance documentation when requested. Registration uploads are optional; existing job verification requirements continue to apply.'},
  {heading:'Prices and payment',text:'Rates, payment timing, taxes, expenses and any platform charges must be agreed for each assignment or in a completed commercial schedule. No new payment amount or fee is established by this draft.'},
  {heading:'Confidentiality and data',text:'Use customer and job information only to carry out authorized work. Do not share account credentials or customer information unnecessarily. Location sharing and photo evidence remain subject to the existing app controls.'},
  {heading:'Changes and disputes',text:'Changes should be recorded in writing. The parties should first contact each other to resolve issues. Governing law, dispute procedures and final termination provisions are to be confirmed before final approval.'},
  {heading:'Electronic acknowledgement',text:'The signer confirms their identity and authority to acknowledge this draft, consents to the electronic signature recorded below, and can retain a copy. Signing records the exact document version and timestamp; it does not remove the draft label or fill unspecified terms.'},
]};
export const agreementForReview={
  version:'review-2',
  title:'Quality Copilot Contractor Service Agreement',
  isPlaceholder:true,
  termMonths:12,
  sections:[
    {
      heading:'Parties and purpose',
      text:'This document sets out the proposed service relationship between Quality Copilot and the contractor identified in the accompanying business profile. The contractor confirms that the information supplied during registration is accurate.'
    },
    {
      heading:'Scope of services',
      text:'The contractor may undertake assignments within the selected main services, specialist sub-services and service areas. The scope, price and schedule of each assignment are agreed separately through the existing quotation and job acceptance process. No minimum volume of work is guaranteed.'
    },
    {
      heading:'Duration and termination',
      text:'The proposed agreement duration is 12 months from the agreed effective date. No ordinary early cancellation is proposed during this period. Applicable legal rights, exceptions and termination provisions remain subject to company approval and applicable law.'
    },
    {
      heading:'Contractor responsibilities',
      text:'The contractor is responsible for performing accepted assignments with reasonable skill, care and diligence, maintaining professional conduct, respecting customer property, communicating progress and supplying required evidence of completed work.'
    },
    {
      heading:'Identification, licences and insurance',
      text:'The contractor must provide applicable identification, licence or trade credentials and insurance documentation for verification. The contractor is responsible for keeping required qualifications and insurance valid. Required insurance limits remain subject to agreement.'
    },
    {
      heading:'Job management and communication',
      text:'The contractor must review assignment requirements before acceptance and communicate material delays, safety issues and changes in scope through the applicable Quality Copilot workflow.'
    },
    {
      heading:'Commercial and payment arrangements',
      text:'Rates, payment schedules, applicable taxes, expenses and platform charges are determined through separately agreed commercial terms or individual assignments. This document does not establish unspecified fees or financial commitments.'
    },
    {
      heading:'Confidentiality and customer information',
      text:'Customer information, addresses, photographs and assignment details must be used only for authorized service delivery. Both parties should protect confidential information and account credentials from unauthorized disclosure.'
    },
    {
      heading:'Changes and dispute resolution',
      text:'Proposed changes to the service relationship should be recorded in writing. The parties should first seek to resolve concerns through direct communication. Governing law, dispute procedures and final legal remedies remain to be confirmed.'
    },
    {
      heading:'Electronic acknowledgement',
      text:'The contractor confirms that they have reviewed this document and are authorized to provide their electronic acknowledgement. The recorded name, timestamp and document reference identify the exact revision reviewed. This acknowledgement does not finalize unspecified commercial or legal terms.'
    }
  ]
};

export const agreementHash=snapshot=>createHash('sha256').update(JSON.stringify(snapshot)).digest('hex');
const escape=value=>String(value??'Not provided').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
export function agreementHtml(agreement){
  const s=typeof agreement.snapshot==='string'?JSON.parse(agreement.snapshot):agreement.snapshot;
  const signature=typeof agreement.signature==='string'?JSON.parse(agreement.signature):agreement.signature;
  const profile=s.profile??{};
  const rows=Object.entries(profile).filter(([,value])=>value!=null&&value!=='').map(([key,value])=>`<p><strong>${escape(key.replace(/([A-Z])/g,' $1'))}</strong><br/>${escape(Array.isArray(value)?value.map(item=>typeof item==='object'?[item.city,item.state,item.country].filter(Boolean).join(', '):item).join('; '):value)}</p>`).join('');
  return `<!doctype html><html><meta charset="utf-8"><title>${escape(s.template.title)}</title><body style="font-family:Arial,sans-serif;line-height:1.6;max-width:800px;margin:32px auto;padding:20px;color:#182218"><h1>${escape(s.template.title)}</h1><p>Agreement ${escape(agreement.id)} · Revision ${escape(agreement.version)}</p><p><strong>${s.template.version==='draft-1'?'DRAFT TEMPLATE — terms require review':'For review and acknowledgement — terms subject to company approval'}</strong></p><h2>Contractor information</h2>${rows}${s.template.sections.map(section=>`<h2>${escape(section.heading)}</h2><p>${escape(section.text)}</p>`).join('')}<h2>Electronic acknowledgement</h2>${signature?`<p>Signed by: ${escape(signature.name)}<br/>Recorded at: ${escape(signature.signedAt)}<br/>Document hash: ${escape(agreement.content_hash)}</p>`:'<p>Not signed.</p>'}<p>Keep this document for your records.</p></body></html>`;
}
