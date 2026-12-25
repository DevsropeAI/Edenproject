const fs=require('node:fs');
const assert=require('node:assert/strict');

const migration='backend/migrations/contractor-review-interactions.mjs';
const source=fs.readFileSync(migration,'utf8');

for(const field of ['contractor_review_photos','image_data','sort_order','mime_type']){
  assert(source.includes(field),'Missing original schema field: '+field);
}

const updates=new Map();

function read(file){
  return updates.get(file)??fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n');
}

function replace(file,before,after){
  const text=read(file);
  assert.equal(text.split(before).length-1,1,'Anchor mismatch: '+file+' '+before);
  updates.set(file,text.replace(before,after));
}

const photos='backend/contractor-review-photos.mjs';

replace(photos,
  'export const MAX_REVIEW_PHOTOS=5;',
  "import {randomUUID} from 'node:crypto';\n\nexport const MAX_REVIEW_PHOTOS=5;"
);

replace(photos,
  '(contractor_id,review_id,position,mime_type,image_bytes)\n      VALUES (?,?,?,?,?)',
  '(contractor_id,review_id,id,sort_order,mime_type,image_data)\n      VALUES (?,?,?,?,?,?)'
);

replace(photos,
  '`,contractorId,reviewId,index,photo.mimeType,photo.bytes);',
  '`,contractorId,reviewId,randomUUID(),index,photo.mimeType,photo.bytes);'
);

replace(photos,
  'SELECT p.position,p.mime_type AS mimeType',
  'SELECT p.sort_order AS position,p.mime_type AS mimeType'
);

replace(photos,
  'ORDER BY p.position',
  'ORDER BY p.sort_order'
);

replace(photos,
  'p.image_bytes AS bytes',
  'p.image_data AS bytes'
);

replace(photos,
  'AND p.position=?',
  'AND p.sort_order=?'
);

const startup='backend/migrations/startup.mjs';

replace(startup,
  "import {runContractorReviewPhotosMigration,version as contractorReviewPhotosVersion} from './contractor-review-photos.mjs';\n",
  ''
);

replace(startup,
  '  {version:contractorReviewPhotosVersion,run:runContractorReviewPhotosMigration},\n',
  ''
);

const tests='backend/contractor-review-photos.test.mjs';

replace(tests,
  "  assert.equal(calls[0][3],0);\n  assert.equal(calls[1][3],1);\n  assert.equal(calls[0][4],'image/jpeg');\n  assert.ok(Buffer.isBuffer(calls[0][5]));",
  "  assert.match(calls[0][3],/^[a-f0-9-]{36}$/);\n  assert.notEqual(calls[0][3],calls[1][3]);\n  assert.equal(calls[0][4],0);\n  assert.equal(calls[1][4],1);\n  assert.equal(calls[0][5],'image/jpeg');\n  assert.ok(Buffer.isBuffer(calls[0][6]));"
);

const engagement='backend/contractor-profile-engagement.mjs';

replace(engagement,
  'import {validateReviewPhotos,insertReviewPhotos}',
  'import {validateReviewPhotos,insertReviewPhotos,listPublishedReviewPhotos,publishedReviewPhoto}'
);

replace(engagement,
  '  async function reviewLike(slug,id,userId,liked){',
  `  async function reviewPhotoList(slug,id){
    ready();
    validateId(id);
    return transaction(async(query)=>{
      const owner=await resolveOwner(query,slug);
      return listPublishedReviewPhotos(query,owner,id);
    });
  }

  async function reviewPhoto(slug,id,position){
    ready();
    validateId(id);
    return transaction(async(query)=>{
      const owner=await resolveOwner(query,slug);
      return publishedReviewPhoto(query,owner,id,position);
    });
  }

  async function reviewLike(slug,id,userId,liked){`
);

replace(engagement,
  'return {reviewLike,reviewLikeState,',
  'return {reviewPhotoList,reviewPhoto,reviewLike,reviewLikeState,'
);

const server='backend/server.mjs';

replace(server,
  '    const reviewInteraction=new RegExp(',
  `    const reviewPhotoRoute=new RegExp('^/api/public-contractors/([a-z0-9-]{1,160})/reviews/([a-f0-9-]{36})/photos(?:/([0-4]))?$').exec(path);

    if(reviewPhotoRoute){
      if(method!=='GET')fail(405,'Method not allowed.');

      const [,slug,id,position]=reviewPhotoRoute;

      if(position===undefined){
        return {photos:await engagement.reviewPhotoList(slug,id)};
      }

      const photo=await engagement.reviewPhoto(slug,id,Number(position));

      return {
        mimeType:photo.mimeType,
        image:Buffer.from(photo.bytes).toString('base64')
      };
    }

    const reviewInteraction=new RegExp(`
);

for(const [file,text] of updates){
  fs.writeFileSync(file,text);
  console.log('UPDATED '+file);
}

console.log('Original migration 032 schema retained.');
console.log('Duplicate migration 033 removed from startup registry.');
console.log('Public photo endpoints added.');