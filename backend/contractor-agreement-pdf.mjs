import PDFDocument from 'pdfkit';

const parse=value=>typeof value==='string'?JSON.parse(value):value;

function readable(value){
  if(value==null||value==='')return 'Not provided';
  if(Array.isArray(value)){
    return value.map(item=>typeof item==='object'&&item!==null
      ?[item.city,item.state,item.country].filter(Boolean).join(', ')
      :String(item)).join('; ');
  }
  return typeof value==='object'?JSON.stringify(value):String(value);
}

export function agreementPdf(agreement){
  return new Promise((resolve,reject)=>{
    const snapshot=parse(agreement.snapshot);
    const signature=parse(agreement.signature);
    if(!snapshot?.template?.sections)throw Error('Agreement snapshot unavailable.');

    const doc=new PDFDocument({
      size:'A4',
      margins:{top:64,right:52,bottom:64,left:52},
      bufferPages:true,
      info:{
        Title:snapshot.template.title,
        Author:'Quality Copilot',
        Subject:'Contractor services agreement'
      }
    });

    const chunks=[];
    doc.on('data',chunk=>chunks.push(chunk));
    doc.on('error',reject);
    doc.on('end',()=>resolve(Buffer.concat(chunks)));

    const green='#81D73F';
    const ink='#182218';
    const muted='#5D6959';
    const left=52;
    const width=doc.page.width-104;

    function pageHeader(){
      doc.save();
      doc.rect(0,0,doc.page.width,9).fill(green);
      doc.restore();
      doc.fillColor(ink);
    }

    pageHeader();
    doc.on('pageAdded',pageHeader);

    function ensure(height){
      if(doc.y+height>doc.page.height-doc.page.margins.bottom){
        doc.addPage();
      }
    }

    function heading(value){
      ensure(72);
      doc.moveDown(.65);
      doc.font('Helvetica-Bold').fontSize(13)
        .fillColor(ink).text(value,{width});
      doc.moveDown(.35);
    }

    function body(value){
      doc.font('Helvetica').fontSize(10.5)
        .fillColor(ink).text(String(value),{
          width,lineGap:4,paragraphGap:7
        });
    }

    function field(label,value){
      if(value==null||value==='')return;
      ensure(45);
      doc.font('Helvetica-Bold').fontSize(9)
        .fillColor(muted).text(label.toUpperCase(),{width});
      doc.font('Helvetica').fontSize(10.5)
        .fillColor(ink).text(readable(value),{width,lineGap:3});
      doc.moveDown(.45);
    }

    doc.font('Helvetica-Bold').fontSize(22)
      .fillColor(ink).text('QUALITY COPILOT',{width});

    doc.moveDown(.5);
    doc.font('Helvetica-Bold').fontSize(26)
      .text('Contractor Service Agreement',{width});

    doc.moveDown(.5);

    doc.font('Helvetica').fontSize(10)
      .fillColor(muted)
      .text('Agreement reference: '+agreement.id,{width})
      .text('Revision: '+agreement.version,{width})
      .text('Prepared: '+readable(snapshot.createdAt),{width});

    doc.moveDown(.7);
    doc.moveTo(left,doc.y).lineTo(left+width,doc.y)
      .lineWidth(2).strokeColor(green).stroke();

    doc.moveDown(.7);

    if(snapshot.template.version==='draft-1'){
      body('DRAFT — Terms require review.');
    }else if(snapshot.template.isPlaceholder){
      body('For review and acknowledgement. Terms remain subject to company approval.');
    }

    heading('Contractor information');

    for(const [key,value] of Object.entries(snapshot.profile??{})){
      field(
        key.replace(/([A-Z])/g,' $1').replace(/^./,c=>c.toUpperCase()),
        value
      );
    }

    heading('Agreement terms');

    snapshot.template.sections.forEach((section,index)=>{
      heading((index+1)+'. '+section.heading);
      body(section.text);
    });

    ensure(170);
    heading('Signature and acknowledgement');

    if(signature){
      field('Signed by',signature.name);
      field('Recorded at',signature.signedAt);
      field('Signature method',signature.type);
      field('Document reference',agreement.content_hash);
      body('The recorded signature applies to this agreement revision.');
    }else{
      body('Contractor name: __________________________________');
      doc.moveDown(.8);
      body('Contractor signature: _______________________________');
      doc.moveDown(.8);
      body('Date: ____________________________________________');
    }

    doc.moveDown(.7);
    body('Quality Copilot representative: ________________________');
    doc.moveDown(.7);
    body('Signature / approval date: ____________________________');
    doc.moveDown(.7);
    body('Retain this document for your records.');

    const pages=doc.bufferedPageRange();

    for(let index=pages.start;index<pages.start+pages.count;index++){
      doc.switchToPage(index);
      const footerY=doc.page.height-42;
      doc.moveTo(left,footerY-10)
        .lineTo(left+width,footerY-10)
        .strokeColor('#DCE5D8').lineWidth(.6).stroke();

      const previousMargin=doc.page.margins.bottom;
      doc.page.margins.bottom=0;

      doc.font('Helvetica').fontSize(8).fillColor(muted)
        .text('Quality Copilot | Contractor Service Agreement',
          left,footerY,{lineBreak:false});

      const pageNumber=`Page ${index-pages.start+1} of ${pages.count}`;
      doc.text(pageNumber,left+width-doc.widthOfString(pageNumber),
        footerY,{lineBreak:false});

      doc.page.margins.bottom=previousMargin;
    }

    doc.end();
  });
}