const fs=require('node:fs');
const assert=require('node:assert/strict');
const cp=require('node:child_process');

const changes=new Map();

function read(file){
  return changes.get(file)??fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n');
}

function replace(file,before,after){
  const text=read(file);
  assert.equal(text.split(before).length-1,1,'Anchor mismatch: '+file+' '+before);
  changes.set(file,text.replace(before,()=>after));
}

const server='backend/server.mjs';

const source=read(server);
const start=source.indexOf('    const reviewPhotoRoute=');
const end=source.indexOf('    const reviewInteraction=new RegExp(',start);

assert(start>=0&&end>start,'Photo route not found');
assert(end-start<2000,'Unexpected photo route size');

changes.set(server,source.slice(0,start)+source.slice(end));

replace(server,
  "const body=await readJson(req,profileSubmission[2]==='reviews'?3500000:32768);",
  'const body=await readJson(req,32768);'
);

const engagement='backend/contractor-profile-engagement.mjs';

replace(engagement,
  "import {validateReviewPhotos,insertReviewPhotos,listPublishedReviewPhotos,publishedReviewPhoto} from './contractor-review-photos.mjs';\n",
  ''
);

replace(engagement,
  '    const photos=validateReviewPhotos(body?.photos);\n',
  ''
);

replace(engagement,
  '      if(photos.length)await insertReviewPhotos(query,owner,reviewId,photos);\n',
  ''
);

const engagementSource=read(engagement);
const photoStart=engagementSource.indexOf('  async function reviewPhotoList(');
const photoEnd=engagementSource.indexOf('  async function reviewLike(',photoStart);

assert(photoStart>=0&&photoEnd>photoStart);
assert(photoEnd-photoStart<2000);

changes.set(engagement,
  engagementSource.slice(0,photoStart)+engagementSource.slice(photoEnd)
);

replace(engagement,
  'return {reviewPhotoList,reviewPhoto,reviewLike,reviewLikeState,',
  'return {reviewLike,reviewLikeState,'
);

const auth='backend/customer-review-auth.mjs';

replace(auth,
  '    completionDate:body?.completionDate,\n    ...(body?.photos!==undefined?{photos:body.photos}:{})',
  '    completionDate:body?.completionDate'
);

const proxy='qualitycopilotwebsite/app/[slug]/engagement/[kind]/route.ts';

replace(proxy,'if(size>3500000)','if(size>32768)');

replace(proxy,',photos:body.photos','');

const originals=new Map();

try{
  for(const [file,text] of changes){
    originals.set(file,fs.readFileSync(file));
    fs.writeFileSync(file,text);
  }

  for(const file of [server,engagement,auth]){
    const result=cp.spawnSync(process.execPath,['--check',file],{stdio:'inherit'});
    assert.equal(result.status,0,'Syntax check failed: '+file);
  }

  for(const file of changes.keys()){
    console.log('UPDATED '+file);
  }
}catch(error){
  for(const [file,original] of originals){
    fs.writeFileSync(file,original);
  }
  throw error;
}

console.log('Review photo upload and public routes disabled.');
console.log('Written reviews, replies, likes and moderation preserved.');
console.log('Existing database migrations and stored data untouched.');