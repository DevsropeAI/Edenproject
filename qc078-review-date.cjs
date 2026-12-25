const fs=require('fs');
const assert=require('assert');

const path='qualitycopilotwebsite/app/[slug]/page.tsx';
const model='qualitycopilotwebsite/lib/contractor-source.ts';

let source=fs.readFileSync(path,'utf8').replace(/\r\n/g,'\n');
const types=fs.readFileSync(model,'utf8');

assert(types.includes('createdAt'),'Review date model unavailable');

const anchor='<ReadMore text={review.message}/>';
assert(source.includes(anchor),'Review body missing');

if(!source.includes('className="qc-review-date"')){
  source=source.replace(anchor,`{review.createdAt && !Number.isNaN(Date.parse(review.createdAt)) && <div className="qc-review-date" style={{fontSize:12,color:'#777',margin:'8px 0 12px'}}>
            {new Intl.DateTimeFormat('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(review.createdAt))}
          </div>}
          ${anchor}`);
}

source=source.replace(
'<strong>Response from {c.businessName}</strong>',
'<strong>Comment from {c.businessName}:</strong>'
);

fs.writeFileSync(path,source);
console.log('Website review date and reply heading updated.');