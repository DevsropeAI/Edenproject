import {randomUUID} from 'node:crypto';

export const MAX_REVIEW_PHOTOS=5;
export const MAX_REVIEW_PHOTO_BYTES=500000;
export const MAX_REVIEW_BODY_BYTES=3500000;

function fail(message){
  throw Object.assign(new Error(message),{status:400});
}

export function validateReviewPhotos(value){
  if(value===undefined)return [];

  if(!Array.isArray(value)||value.length>MAX_REVIEW_PHOTOS){
    fail('Select up to five review photos.');
  }

  return value.map(photo=>{
    if(typeof photo!=='string'||
       !photo.length||
       photo.length>Math.ceil(MAX_REVIEW_PHOTO_BYTES/3)*4||
       !/^[A-Za-z0-9+/]+={0,2}$/.test(photo)){
      fail('Invalid review photo.');
    }

    const bytes=Buffer.from(photo,'base64');

    if(!bytes.length||
       bytes.length>MAX_REVIEW_PHOTO_BYTES||
       bytes.toString('base64')!==photo){
      fail('Invalid review photo size or encoding.');
    }

    let mimeType;

    if(bytes.length>=4&&
       bytes[0]===255&&bytes[1]===216&&bytes[2]===255&&
       bytes[bytes.length-2]===255&&
       bytes[bytes.length-1]===217){
      mimeType='image/jpeg';
    }else if(bytes.length>=33&&
      bytes.subarray(0,8).equals(
        Buffer.from([137,80,78,71,13,10,26,10])
      )&&bytes.toString('ascii',12,16)==='IHDR'){
      mimeType='image/png';
    }else if(bytes.length>=20&&
      bytes.toString('ascii',0,4)==='RIFF'&&
      bytes.toString('ascii',8,12)==='WEBP'&&
      bytes.readUInt32LE(4)+8===bytes.length){
      mimeType='image/webp';
    }else{
      fail('Only JPEG, PNG and WebP photos are supported.');
    }

    return {bytes,mimeType};
  });
}

export async function insertReviewPhotos(
  query,contractorId,reviewId,photos
){
  for(let index=0;index<photos.length;index++){
    const photo=photos[index];

    await query(`
      INSERT INTO contractor_review_photos
      (contractor_id,review_id,id,sort_order,mime_type,image_data)
      VALUES (?,?,?,?,?,?)
    `,contractorId,reviewId,randomUUID(),index,photo.mimeType,photo.bytes);
  }
}

export async function listPublishedReviewPhotos(
  query,contractorId,reviewId
){
  return query(`
    SELECT p.sort_order AS position,p.mime_type AS mimeType
    FROM contractor_review_photos p
    INNER JOIN contractor_profile_reviews r
      ON r.contractor_id=p.contractor_id
      AND r.id=p.review_id
    INNER JOIN contractor_profile_review_submissions s
      ON s.contractor_id=p.contractor_id
      AND s.id=p.review_id
    WHERE p.contractor_id=?
      AND p.review_id=?
      AND r.published=1
      AND s.moderation_status='approved'
    ORDER BY p.sort_order
  `,contractorId,reviewId);
}

export async function publishedReviewPhoto(
  query,contractorId,reviewId,position
){
  if(!Number.isInteger(position)||position<0||
     position>=MAX_REVIEW_PHOTOS){
    fail('Invalid photo.');
  }

  const [photo]=await query(`
    SELECT p.mime_type AS mimeType,p.image_data AS bytes
    FROM contractor_review_photos p
    INNER JOIN contractor_profile_reviews r
      ON r.contractor_id=p.contractor_id
      AND r.id=p.review_id
    INNER JOIN contractor_profile_review_submissions s
      ON s.contractor_id=p.contractor_id
      AND s.id=p.review_id
    WHERE p.contractor_id=?
      AND p.review_id=?
      AND p.sort_order=?
      AND r.published=1
      AND s.moderation_status='approved'
  `,contractorId,reviewId,position);

  if(!photo){
    throw Object.assign(
      new Error('Photo unavailable.'),{status:404}
    );
  }

  return photo;
}