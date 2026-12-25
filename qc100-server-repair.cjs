const fs=require('fs');
const assert=require('assert/strict');
const cp=require('child_process');
const file='backend/server.mjs';
const original=fs.readFileSync(file,'utf8');

const start=original.indexOf('    const reviewPhotoRoute=');
const end=original.lastIndexOf('    const reviewInteraction=new RegExp(');

assert(start>=0 && end>start,'Unexpected route structure');

const block=[
"    const reviewPhotoRoute=new RegExp('^/api/public-contractors/([a-z0-9-]{1,160})/reviews/([a-f0-9-]{36})/photos(?:/([0-4]))?$').exec(path);",
"    if(reviewPhotoRoute){",
"      if(method!=='GET')fail(405,'Method not allowed.');",
"      const [,slug,id,position]=reviewPhotoRoute;",
"      if(position===undefined){",
"        return {photos:await engagement.reviewPhotoList(slug,id)};",
"      }",
"      const photo=await engagement.reviewPhoto(slug,id,Number(position));",
"      return {mimeType:photo.mimeType,image:Buffer.from(photo.bytes).toString('base64')};",
"    }",
""
].join('\n');

const repaired=original.slice(0,start)+block+original.slice(end);

assert.equal(repaired.split('const reviewPhotoRoute=').length,2);
assert.equal(repaired.split('const reviewInteraction=').length,2);

fs.writeFileSync(file,repaired);

const check=cp.spawnSync(process.execPath,['--check',file],{stdio:'inherit'});

if(check.status!==0){
  fs.writeFileSync(file,original);
  throw Error('Repair failed; original restored.');
}

console.log('Server syntax repaired successfully.');
console.log('Original lines:',original.split('\n').length);
console.log('Repaired lines:',repaired.split('\n').length);