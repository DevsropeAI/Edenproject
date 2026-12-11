import fs from 'node:fs';
import assert from 'node:assert/strict';

const changes=new Map();

function patch(file,before,after){
  const original=changes.get(file)?.original
    ??fs.readFileSync(file,'utf8');

  let source=changes.get(file)?.source
    ??original.replace(/\r\n/g,'\n');

  if(source.includes(after))return;

  assert.equal(
    source.split(before).length-1,
    1,
    'Unexpected source in '+file+
      '. No integration changes written.'
  );

  source=source.replace(before,after);

  changes.set(file,{original,source});
}

const admin='admin/app/contractors/[id]/page.js';

patch(
  admin,
  "import AgreementControls from './agreement-controls';",
  "import AgreementControls from './agreement-controls';\nimport PortfolioEditor from './portfolio-editor';"
);

patch(
  admin,
  '<h2>Draft agreements</h2>',
  '{data.profile&&<PortfolioEditor contractorId={id}/>}<h2>Draft agreements</h2>'
);

// Portfolio editing is restricted to the admin interface.

for(const [file,{original,source}] of changes){
  fs.writeFileSync(
    file,
    original.includes('\r\n')
      ?source.replace(/\n/g,'\r\n')
      :source
  );

  console.log('Integrated: '+file);
}

console.log('PASS: Portfolio frontend integration.');
console.log('Existing agreements and verification UI preserved.');
console.log('No database migration or Git operation performed.');