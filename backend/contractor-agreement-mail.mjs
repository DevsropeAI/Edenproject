import {agreementPdf} from './contractor-agreement-pdf.mjs';

export function createAgreementMailer(transport,from,adminEmail){
  return async({email,signed,agreement,html})=>{
    const subject=`Quality Copilot - ${signed?'signed contractor agreement':'contractor service agreement for review'} - revision ${agreement.version}`;
    const text=signed?'A signed contractor agreement acknowledgement has been recorded. The attached copy includes the recorded signer and timestamp. Open the contractor profile in admin to review the recorded signature.':'Your Contractor Service Agreement is attached as a PDF. OPEN QUALITY COPILOT, GO TO PROFILE > BUSINESS PROFILE & AGREEMENTS, AND REVIEW THE AGREEMENT BEFORE SIGNING.';
    const signature=typeof agreement.signature==='string'?JSON.parse(agreement.signature):agreement.signature;
    const pdf=await agreementPdf(agreement);
    const attachments=[{filename:`Quality-Copilot-Contractor-Agreement-${agreement.version}${signed?'-signed':''}.pdf`,content:pdf,contentType:'application/pdf'}];
    if(signed&&signature?.file)attachments.push({filename:'Signed-return.'+(signature.contentType==='application/pdf'?'pdf':signature.contentType.split('/')[1]),content:Buffer.from(signature.file,'base64'),contentType:signature.contentType});
    const result=await transport.sendMail({from,to:signed?adminEmail:email,subject,text,
      attachments});
    if(result?.rejected?.length||Array.isArray(result?.accepted)&&!result.accepted.length)throw Error('Agreement recipient rejected.');
  };
}
