import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {randomUUID} from 'node:crypto';
import {image} from './marketplace.mjs';

const fail=(status,message)=>{
  throw Object.assign(Error(message),{status});
};

const maxBytes=2*1024*1024;

const directory=path.resolve(
  process.env.QC_PORTFOLIO_MEDIA_DIR||
  path.join(os.homedir(),'QualityCopilot-private-media','portfolio')
);

function filename(key){
  if(!/^[a-f0-9-]{36}\.(jpg|png|webp)$/.test(key)){
    fail(404,'Media unavailable.');
  }

  return path.join(directory,key);
}

export function decodeImage(value){
  if(typeof value!=='string'||
     value.length>Math.ceil(maxBytes/3)*4){
    fail(400,'Choose an image up to 2 MB.');
  }

  image(value);

  const bytes=Buffer.from(value,'base64');

  if(!bytes.length||bytes.length>maxBytes||
     bytes.toString('base64')!==value){
    fail(400,'Invalid image.');
  }

  let extension;
  let mimeType;

  if(bytes.subarray(0,3).equals(Buffer.from([255,216,255]))){
    extension='jpg';
    mimeType='image/jpeg';
  }else if(bytes.subarray(0,8).equals(
    Buffer.from([137,80,78,71,13,10,26,10])
  )){
    extension='png';
    mimeType='image/png';
  }else if(
    bytes.subarray(0,4).toString()==='RIFF'&&
    bytes.subarray(8,12).toString()==='WEBP'
  ){
    extension='webp';
    mimeType='image/webp';
  }else{
    fail(400,'Use JPEG, PNG or WebP.');
  }

  return {bytes,extension,mimeType};
}

export async function readPortfolioImage(row){
  if(!row||row.media_type!=='image'||
     !['image/jpeg','image/png','image/webp'].includes(row.mime_type)){
    fail(404,'Image unavailable.');
  }

  let bytes;

  try{
    bytes=await fs.readFile(filename(row.storage_key));
  }catch(error){
    if(error.code==='ENOENT')fail(404,'Image unavailable.');
    throw error;
  }

  if(bytes.length!==Number(row.size_bytes)||bytes.length>maxBytes){
    fail(409,'Invalid stored image.');
  }

  return {
    mimeType:row.mime_type,
    image:bytes.toString('base64')
  };
}

export function createProfileMedia({
  transaction,ensure,ownedProject
}){
  async function listMedia(contractorId){
    return transaction(contractorId,async(ctx)=>{
      const media=await ctx.run(
        `SELECT id,project_id AS projectId,purpose,
         media_type AS mediaType,mime_type AS mimeType,
         size_bytes AS sizeBytes,caption
         FROM contractor_portfolio_media
         WHERE contractor_id=?
         ORDER BY sort_order,created_at,id`,
        contractorId
      );

      return {media};
    });
  }

  async function uploadImage(contractorId,body){
    const projectId=body?.projectId??null;
    const {bytes,extension,mimeType}=decodeImage(body?.image);

    return transaction(contractorId,async(ctx)=>{
      await ensure(ctx);

      if(projectId!==null){
        await ownedProject(ctx,projectId);
      }

      const total=await ctx.first(
        `SELECT COUNT(*) AS n
         FROM contractor_portfolio_media
         WHERE contractor_id=?`,
        contractorId
      );

      if(Number(total.n)>=300){
        fail(409,'Portfolio media limit reached.');
      }

      const group=await ctx.first(
        `SELECT COUNT(*) AS n,
         COALESCE(MAX(sort_order),-1) AS lastOrder
         FROM contractor_portfolio_media
         WHERE contractor_id=? AND project_id <=> ?`,
        contractorId,projectId
      );

      if(Number(group.n)>=30){
        fail(409,'Maximum 30 images per gallery.');
      }

      const id=randomUUID();
      const key=id+'.'+extension;

      await fs.mkdir(directory,{recursive:true,mode:0o700});

      await fs.writeFile(filename(key),bytes,{
        flag:'wx',mode:0o600
      });

      try{
        await ctx.run(
          `INSERT INTO contractor_portfolio_media
           (id,contractor_id,project_id,purpose,
            media_type,storage_key,mime_type,size_bytes,
            caption,sort_order,is_cover)
           VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
          id,contractorId,projectId,
          projectId===null?'cover':'project',
          'image',key,mimeType,bytes.length,'',
          Number(group.lastOrder)+1,
          Number(Number(group.n)===0)
        );
      }catch(error){
        await fs.unlink(filename(key)).catch(()=>{});
        throw error;
      }

      return {id};
    });
  }

  async function ownedMedia(ctx,id){
    const row=await ctx.first(
      `SELECT id,storage_key,mime_type,size_bytes,media_type
       FROM contractor_portfolio_media
       WHERE contractor_id=? AND id=?`,
      ctx.contractorId,id
    );

    if(!row)fail(404,'Media unavailable.');

    return row;
  }

  async function readMedia(contractorId,id){
    return transaction(contractorId,async(ctx)=>
      readPortfolioImage(await ownedMedia(ctx,id))
    );
  }

  async function deleteMedia(contractorId,id){
    const key=await transaction(contractorId,async(ctx)=>{
      const row=await ownedMedia(ctx,id);

      await ctx.run(
        `DELETE FROM contractor_portfolio_media
         WHERE contractor_id=? AND id=?`,
        contractorId,id
      );

      return row.storage_key;
    });

    await fs.unlink(filename(key)).catch(error=>{
      if(error.code!=='ENOENT'){
        console.warn('Portfolio file cleanup required.');
      }
    });

    return {deleted:true};
  }

  async function saveVisibility(contractorId,body){
    for(const key of ['published','showPhone','showAddress']){
      if(typeof body?.[key]!=='boolean'){
        fail(400,'Invalid visibility setting.');
      }
    }

    if(body.published&&body.confirmPublication!==true){
      fail(400,'Confirm authorization to publish this business.');
    }

    return transaction(contractorId,async(ctx)=>{
      await ensure(ctx);

      if(body.published){
        const logo=await ctx.first(
          `SELECT kind FROM account_images
           WHERE user_id=? AND kind='profile'`,
          contractorId
        );

        if(!logo){
          fail(409,'Add the business logo before publishing.');
        }
      }

      await ctx.run(
        `UPDATE contractor_public_profiles
         SET published=?,show_phone=?,show_address=?,
             version=version+1
         WHERE contractor_id=?`,
        Number(body.published),
        Number(body.showPhone),
        Number(body.showAddress),
        contractorId
      );

      return {saved:true};
    });
  }

  return {
    listMedia,uploadImage,readMedia,deleteMedia,saveVisibility
  };
}