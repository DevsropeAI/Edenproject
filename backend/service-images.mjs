import {createHash} from 'node:crypto';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {image} from './marketplace.mjs';

const directory=new URL('./data/service-images/',import.meta.url);
export async function saveServiceImage(base64){
  image(base64);
  if(!base64)throw Object.assign(new Error('Choose an image.'),{status:400});
  const bytes=Buffer.from(base64,'base64');
  const extension=bytes[0]===0xff?'jpg':bytes[0]===0x89?'png':'webp';
  const name=createHash('sha256').update(bytes).digest('hex')+'.'+extension;
  await mkdir(directory,{recursive:true});
  await writeFile(new URL(name,directory),bytes);
  return {imageUrl:'/api/service-images/'+name};
}
export async function readServiceImage(path){
  const match=/^\/api\/service-images\/([a-f0-9]{64}\.(jpg|png|webp))$/.exec(path);
  if(!match)return null;
  try{return {bytes:await readFile(new URL(match[1],directory)),type:match[2]==='jpg'?'image/jpeg':'image/'+match[2]};}
  catch(error){if(error.code==='ENOENT')return null;throw error;}
}
