function fail(status,message){
  throw Object.assign(new Error(message),{status});
}

export function validateReviewInteraction(reviewId,userId,liked){
  if(
    typeof reviewId!=='string'||
    !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(reviewId)
  ){
    fail(400,'Invalid review.');
  }

  if(
    typeof userId!=='string'||
    !/^[a-f0-9]{64}$/.test(userId)
  ){
    fail(401,'Sign in to continue.');
  }

  if(typeof liked!=='boolean'){
    fail(400,'Invalid like state.');
  }
}

export async function setReviewLike(
  query,contractorId,reviewId,userId,liked
){
  validateReviewInteraction(reviewId,userId,liked);

  const [review]=await query(`
    SELECT id FROM contractor_profile_reviews
    WHERE contractor_id=? AND id=? AND published=1
    FOR UPDATE
  `,contractorId,reviewId);

  if(!review){
    fail(404,'Review unavailable.');
  }

  if(liked){
    await query(`
      INSERT INTO contractor_review_likes
      (contractor_id,review_id,user_id)
      VALUES (?,?,?)
      ON DUPLICATE KEY UPDATE user_id=user_id
    `,contractorId,reviewId,userId);
  }else{
    await query(`
      DELETE FROM contractor_review_likes
      WHERE contractor_id=? AND review_id=? AND user_id=?
    `,contractorId,reviewId,userId);
  }

  const [result]=await query(`
    SELECT COUNT(*) AS likeCount
    FROM contractor_review_likes
    WHERE contractor_id=? AND review_id=?
  `,contractorId,reviewId);

  return {
    success:true,
    liked,
    likeCount:Number(result?.likeCount??0)
  };
}

export async function getReviewLikeState(
  query,contractorId,reviewId,userId=null
){
  const [review]=await query(`
    SELECT id FROM contractor_profile_reviews
    WHERE contractor_id=? AND id=? AND published=1
  `,contractorId,reviewId);

  if(!review)fail(404,'Review unavailable.');

  const [result]=await query(`
    SELECT COUNT(*) AS likeCount,
      COALESCE(MAX(user_id=?),0) AS liked
    FROM contractor_review_likes
    WHERE contractor_id=? AND review_id=?
  `,userId??'',contractorId,reviewId);

  return {
    likeCount:Number(result?.likeCount??0),
    liked:Boolean(Number(result?.liked??0))
  };
}