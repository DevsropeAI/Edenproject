const fs=require('fs');
const assert=require('assert');
const staged=new Map();

const roots=['lib','customer_app/lib'];

for(const root of roots){
  const path=root+'/features/home/presentation/screens/marketplace_screens.dart';
  const source=fs.readFileSync(path,'utf8');
  const references=source.match(/\b_mint\b/g)||[];

  if(references.length===1){
    const pattern=/^[ \t]*const[^\r\n;]*\b_mint\s*=[^\r\n;]+;[ \t]*\r?\n/m;
    assert(pattern.test(source),'Unexpected declaration: '+path);
    staged.set(path,source.replace(pattern,''));
  }else{
    console.log('Preserved existing declaration:',path);
  }
}

for(const [path,source] of staged){
  fs.writeFileSync(path,source);
  console.log('CLEANED:',path);
}

const required=[
  'contractor_public_profile.dart',
  'qc_profile_reviews.dart',
  'qc_ideas_collections.dart',
  'qc_find_pros.dart',
  'qc_message_dialog.dart',
  'qc_directory_card.dart'
];

for(const root of roots){
  for(const name of required){
    const path=root+'/features/home/presentation/screens/'+name;
    assert(fs.existsSync(path),'Missing '+path);
    console.log('VERIFIED FILE:',path);
  }
}

const backend=fs.readFileSync(
  'backend/contractor-profile-engagement.mjs','utf8'
);

assert(backend.includes('async function replyToReview'));
assert(backend.includes('businessReply'));

const routes=fs.readFileSync(
  'backend/contractor-showcase-routes.mjs','utf8'
);

assert(routes.includes('engagement.replyToReview'));

const bridge=fs.readFileSync(
  'admin/app/showcase-actions.js','utf8'
);

assert(bridge.includes("action==='replyToReview'"));

console.log('QC087 structural validation passed.');