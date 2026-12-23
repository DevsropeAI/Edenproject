import {unzipSync} from 'fflate';

const imageTypes={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp'};
const maxImage=2*1024*1024;
export const portfolioZipLimitMb=500;
const maxPortfolioArchive=portfolioZipLimitMb*1024*1024;
const maxMaterialArchive=100*1024*1024;
const maxGallery=50;
const signatures={
  'image/jpeg':[[0,[255,216,255]]],
  'image/png':[[0,[137,80,78,71,13,10,26,10]]],
  'image/webp':[[0,[82,73,70,70]],[8,[87,69,66,80]]]
};

function location(name){
  const parts=name.split('/');
  if(parts.some(part=>!part||part==='.'||part==='..'||part.startsWith('.')||/[\\\x00-\x1f]/.test(part)))return null;
  const extension=parts.at(-1).split('.').at(-1).toLowerCase();
  if(parts.length===3&&parts[0].toLowerCase()==='projects'&&parts[2].toLowerCase()==='tags.txt'){
    const name=parts[1].trim();
    if(!name||name.length>180)throw Error('Invalid project folder name.');
    return {type:'project_tags',filename:parts[2],name};
  }
  if(!Object.hasOwn(imageTypes,extension))return null;
  const filename=parts.at(-1);
  if(parts.length===1&&/^logo\./i.test(filename))return {type:'logo',extension,filename};
  const folder=parts[0].toLowerCase();
  if(parts.length===2&&folder==='cover-photos')return {type:'cover_photo',extension,filename};
  if(parts.length===3&&['projects','ideabooks'].includes(folder)){
    const name=parts[1].trim();
    if(!name||name.length>180)throw Error('Gallery folder names must be between 1 and 180 characters.');
    return {type:folder,extension,filename,name};
  }
  return null;
}

export async function readShowcaseZip(file){
  if(!file.size||file.size>maxPortfolioArchive)throw Error('Choose a ZIP file up to '+portfolioZipLimitMb+' MB.');
  const entries=new Map();
  let bytes=0;
  const extracted=unzipSync(new Uint8Array(await file.arrayBuffer()),{
    filter(entry){
      const details=location(entry.name);
      if(!details)return false;
      if(entries.has(entry.name))throw Error('Duplicate ZIP entry: '+entry.name);
      if(details.type==='project_tags'&&entry.originalSize>16384)throw Error('tags.txt must be 16 KB or smaller.');
      if(details.type!=='project_tags'&&entry.originalSize<1)throw Error(details.filename+' is empty.');
      if(details.type!=='projects'&&entry.originalSize>maxImage)throw Error(details.filename+' must be 2 MB or smaller.');
      bytes+=entry.originalSize;
      if(bytes>maxPortfolioArchive)throw Error('The selected images exceed '+portfolioZipLimitMb+' MB after extraction.');
      entries.set(entry.name,details);
      return true;
    }
  });
  const batch={logo:null,covers:[],projects:[],ideabooks:[],count:0};
  const galleries=new Map();
  const projectTags=new Map();
  const ordered=[...entries].sort(([a],[b])=>a.localeCompare(b,undefined,{numeric:true}));
  for(const [filePath,{type,extension,filename,name}] of ordered){
    const contents=extracted[filePath];
    if(type==='project_tags'){
      const key='projects/'+name.toLowerCase();
      if(projectTags.has(key))throw Error(name+' has multiple tags.txt files.');
      const raw=new TextDecoder('utf-8',{fatal:true}).decode(contents);
      const tags=[];
      const seen=new Set();
      for(const line of raw.split(/\r\n|\n|\r/)){
        const tag=line.trim().replace(/\s+/gu,' ');
        if(!tag||seen.has(tag.toLowerCase()))continue;
        if(tag.length>40)throw Error(name+': each tag must be 40 characters or fewer.');
        seen.add(tag.toLowerCase());
        tags.push(tag);
      }
      if(tags.length>12)throw Error(name+': use up to 12 unique tags.');
      projectTags.set(key,tags);
      delete extracted[filePath];
      continue;
    }
    if(!contents?.length||(type!=='projects'&&contents.length>maxImage))throw Error(filename+' could not be read as a supported image.');
    const mime=imageTypes[extension];
    if(!signatures[mime].every(([offset,bytes])=>bytes.every((byte,index)=>contents[offset+index]===byte))){
      throw Error(filename+' does not match its image format.');
    }
    const file=new File([contents],filename,{type:mime});
    delete extracted[filePath];
    batch.count++;
    if(type==='logo'){
      if(batch.logo)throw Error('Use a single logo file.');
      batch.logo=file;
    }else if(type==='cover_photo'){
      batch.covers.push(file);
    }else{
      const key=type+'/'+name.toLowerCase();
      let gallery=galleries.get(key);
      if(!gallery){
        gallery={key,type,name,files:[]};
        galleries.set(key,gallery);
        batch[type].push(gallery);
      }
      gallery.files.push(file);
      if(gallery.files.length>maxGallery)throw Error(name+' has more than 50 images.');
    }
  }
  for(const gallery of batch.projects){
    if(projectTags.has(gallery.key))gallery.tags=projectTags.get(gallery.key);
  }
  for(const key of projectTags.keys()){
    if(!galleries.has(key))throw Error('Add at least one image to '+key.slice(9)+'.');
  }
  if(batch.covers.length>maxGallery)throw Error('Use up to 50 profile cover photos.');
  if(!batch.count)throw Error('Add images in the Projects, Ideabooks or Cover-photos folders, or include a logo file.');
  return batch;
}

function hex(bytes){
  return Array.from(bytes,byte=>byte.toString(16).padStart(2,'0')).join('');
}

export async function importId(...parts){
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(parts))));
  hash[6]=(hash[6]&15)|64;
  hash[8]=(hash[8]&63)|128;
  const id=hex(hash.subarray(0,16));
  return [id.slice(0,8),id.slice(8,12),id.slice(12,16),id.slice(16,20),id.slice(20)].join('-');
}

export async function imageImportId(contractorId,ownerType,ownerId,file){
  const digest=hex(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())));
  return importId(contractorId,ownerType,ownerId,digest);
}

export async function readMaterialZip(file){
  if(!file.size||file.size>maxMaterialArchive)throw Error('Choose a ZIP file up to 100 MB.');
  let bytes=0,count=0;
  const entries=unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:entry=>{
    const parts=entry.name.split('/');
    const name=parts.at(-1);
    if(parts.some(part=>!part||part.startsWith('.')||part==='__MACOSX'||/[\\\x00-\x1f]/.test(part)))return false;
    const ext=name.split('.').at(-1).toLowerCase();
    if(!Object.hasOwn(imageTypes,ext))return false;
    if(entry.originalSize<1||entry.originalSize>maxImage)throw Error(name+' must be 2 MB or smaller.');
    bytes+=entry.originalSize;
    if(bytes>maxMaterialArchive||++count>200)throw Error('Import up to 200 images and 100 MB per ZIP.');
    return true;
  }});
  const items=Object.entries(entries).sort(([a],[b])=>a.localeCompare(b,undefined,{numeric:true})).map(([path,contents])=>{
    const name=path.split('/').at(-1),mime=imageTypes[name.split('.').at(-1).toLowerCase()];
    if(!signatures[mime].every(([offset,expected])=>expected.every((byte,i)=>contents[offset+i]===byte)))throw Error(name+' does not match its image format.');
    const title=name.replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').trim().slice(0,160);
    if(!title)throw Error('Give each material image a descriptive filename.');
    return {path,title,file:new File([contents],name,{type:mime})};
  });
  if(!items.length)throw Error('Add JPG, PNG or WebP images to the ZIP.');
  return items;
}
