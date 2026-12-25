const fs=require('node:fs');
const assert=require('node:assert/strict');

const staged=new Map();

function read(file){
  return staged.get(file)??fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n');
}

function replace(file,before,after){
  const source=read(file);
  const count=source.split(before).length-1;
  assert.equal(count,1,'Expected one anchor in '+file+': '+before);
  staged.set(file,source.replace(before,after));
}

function prepend(file,value){
  staged.set(file,value+'\n'+read(file));
}

const startup='backend/migrations/startup.mjs';

replace(startup,
  "import {runContractorReviewInteractionsMigration,version as contractorReviewInteractionsVersion} from './contractor-review-interactions.mjs';",
  "import {runContractorReviewInteractionsMigration,version as contractorReviewInteractionsVersion} from './contractor-review-interactions.mjs';\nimport {runContractorReviewPhotosMigration,version as contractorReviewPhotosVersion} from './contractor-review-photos.mjs';"
);

replace(startup,
  '  {version:contractorReviewInteractionsVersion,run:runContractorReviewInteractionsMigration},',
  '  {version:contractorReviewInteractionsVersion,run:runContractorReviewInteractionsMigration},\n  {version:contractorReviewPhotosVersion,run:runContractorReviewPhotosMigration},'
);

const auth='backend/customer-review-auth.mjs';

replace(auth,
  '    completionDate:body?.completionDate',
  '    completionDate:body?.completionDate,\n    ...(body?.photos!==undefined?{photos:body.photos}:{})'
);

const engagement='backend/contractor-profile-engagement.mjs';

prepend(engagement,
  "import {validateReviewPhotos,insertReviewPhotos} from './contractor-review-photos.mjs';"
);

replace(engagement,
  '    const completed=completionDate(body?.completionDate);',
  '    const completed=completionDate(body?.completionDate);\n    const photos=validateReviewPhotos(body?.photos);'
);

replace(engagement,
  `      await checkFrequency(query,'contractor_profile_review_submissions','reviewer_email',owner,address);
      await query(`,
  `      await checkFrequency(query,'contractor_profile_review_submissions','reviewer_email',owner,address);
      const reviewId=randomUUID();
      await query(`
);

replace(engagement,
  "      `,owner,randomUUID(),name,address,rating,message,completed);\n      return {success:true,status:'pending'};",
  "      `,owner,reviewId,name,address,rating,message,completed);\n      if(photos.length)await insertReviewPhotos(query,owner,reviewId,photos);\n      return {success:true,status:'pending'};"
);

const server='backend/server.mjs';

const serverSource=read(server);

const submissionStart=serverSource.indexOf('const profileSubmission=');

assert.ok(submissionStart>=0,'Review submission route missing');

const bodyAnchor='const body=await readJson(req,32768);';

const bodyPosition=serverSource.indexOf(bodyAnchor,submissionStart);

assert.ok(
  bodyPosition>=0&&bodyPosition-submissionStart<1500,
  'Review submission body limit anchor missing'
);

staged.set(server,
  serverSource.slice(0,bodyPosition)+
  "const body=await readJson(req,profileSubmission[2]==='reviews'?3500000:32768);"+
  serverSource.slice(bodyPosition+bodyAnchor.length)
);

const proxy='qualitycopilotwebsite/app/[slug]/engagement/[kind]/route.ts';

let proxySource=read(proxy);

const exportStart=proxySource.indexOf('export async function POST(');

assert.ok(exportStart>=0);

const original=proxySource.slice(0,exportStart);

let review=proxySource.slice(exportStart);

assert.equal(review.split('if(size>32768)').length-1,1);

review=review.replace('if(size>32768)','if(size>3500000)');

const bodyMatch=review.match(/body:\s*JSON\.stringify\(\s*\{[\s\S]*?\}\s*\)/);

assert.ok(bodyMatch,'Review proxy payload not found');

if(!bodyMatch[0].includes('photos:')){
  const updated=bodyMatch[0].replace(/\}\s*\)$/,
    ',photos:body.photos})'
  );

  review=review.replace(bodyMatch[0],updated);
}

staged.set(proxy,original+review);

for(const [file,source] of staged){
  fs.writeFileSync(file,source,'utf8');
  console.log('Updated '+file);
}

console.log('Review photo integration completed.');