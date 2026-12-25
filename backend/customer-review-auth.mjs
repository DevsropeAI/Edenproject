export function requireReviewCustomer(user){
  if(!user){
    throw Object.assign(
      new Error('Sign in to submit a review.'),
      {status:401}
    );
  }

  if(
    Number(user.customer)!==1 ||
    Number(user.contractor)===1 ||
    Number(user.blocked)===1 ||
    user.role==='team_member' ||
    user.role==='admin'
  ){
    throw Object.assign(
      new Error('Only customer accounts can submit reviews.'),
      {status:403}
    );
  }

  return user;
}

export function customerReviewBody(user,body){
  requireReviewCustomer(user);

  return {
    name:user.name,
    email:user.email,
    rating:body?.rating,
    message:body?.message,
    completionDate:body?.completionDate
  };
}