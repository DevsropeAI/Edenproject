import {setReviewLike,getReviewLikeState} from './contractor-review-interactions.mjs';
import {randomUUID} from 'node:crypto';

function fail(status,message){
  throw Object.assign(new Error(message),{status});
}

function text(value,label,max,required=true){
  if(value==null&&!required)return '';
  if(typeof value!=='string')fail(400,label+' is invalid.');
  const result=value.trim();
  if((required&&!result)||result.length>max){
    fail(400,label+' is invalid.');
  }
  return result;
}

function email(value){
  const result=text(value,'Email',254).toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result)){
    fail(400,'Enter a valid email address.');
  }
  return result;
}

function completionDate(value){
  if(value==null||value==='')return null;
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)){
    fail(400,'Enter a valid completion date.');
  }
  const date=new Date(value+'T00:00:00Z');
  if(!Number.isFinite(date.getTime())||
    date.toISOString().slice(0,10)!==value||
    value>new Date().toISOString().slice(0,10)||
    value<'1900-01-01'){
    fail(400,'Enter a valid completion date.');
  }
  return value;
}

function validateId(id){
  if(typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id)){
    fail(400,'Invalid submission.');
  }
  return id;
}

export function createContractorProfileEngagement({
  db,enabled=false,slugHistoryEnabled=false
}){
  const run=async(sql,...args)=>(await db.execute(sql,args))[0];

  function ready(){
    if(!enabled)fail(503,'Profile submissions are temporarily unavailable.');
  }

  async function transaction(work){
    ready();
    const c=await db.getConnection();
    try{
      await c.beginTransaction();
      const query=async(sql,...args)=>(await c.execute(sql,args))[0];
      const result=await work(query);
      await c.commit();
      return result;
    }catch(error){
      await c.rollback();
      throw error;
    }finally{
      c.release();
    }
  }

  async function resolveOwner(query,slug){
    if(typeof slug!=='string'||slug.length>160||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)){
      fail(404,'Contractor unavailable.');
    }
    const condition=slugHistoryEnabled
      ?'EXISTS (SELECT 1 FROM contractor_profile_slugs h WHERE h.slug=? AND h.contractor_id=p.contractor_id)'
      :'p.slug=?';
    const [owner]=await query(`
      SELECT p.contractor_id AS id
      FROM contractor_public_profiles p
      JOIN users u ON u.id=p.contractor_id
      JOIN contractor_showcase_profiles s ON s.contractor_id=p.contractor_id
      WHERE ${condition}
      AND p.published=1 AND u.contractor=1 AND u.blocked=0
      FOR UPDATE
    `,slug);
    if(!owner)fail(404,'Contractor unavailable.');
    return owner.id;
  }

  async function checkFrequency(query,table,emailColumn,id,address){
    const [row]=await query(
      'SELECT COUNT(*) AS n FROM '+table+
      ' WHERE contractor_id=? AND '+emailColumn+'=?'+
      ' AND created_at>=CURRENT_TIMESTAMP-INTERVAL 1 HOUR',
      id,address
    );
    if(Number(row.n)>=3){
      fail(429,'Too many submissions. Please try again later.');
    }
  }

  async function submitMessage(slug,body){
    ready();
    const name=text(body?.name,'Name',120);
    const address=email(body?.email);
    const phone=text(body?.phone,'Phone',35,false);
    const message=text(body?.message,'Message',5000);
    return transaction(async(query)=>{
      const owner=await resolveOwner(query,slug);
      await checkFrequency(query,'contractor_profile_messages','sender_email',owner,address);
      await query(`
        INSERT INTO contractor_profile_messages
        (contractor_id,id,sender_name,sender_email,sender_phone,message)
        VALUES (?,?,?,?,?,?)
      `,owner,randomUUID(),name,address,phone,message);
      return {success:true};
    });
  }

  async function submitReview(slug,body,reviewerId){
    ready();
    const name=text(body?.name,'Name',120);
    const address=email(body?.email);
    const message=text(body?.message,'Review',3000);
    const rating=body?.rating;
    if(!Number.isInteger(rating)||rating<1||rating>5){
      fail(400,'Select a rating between one and five stars.');
    }
    const completed=completionDate(body?.completionDate);
    return transaction(async(query)=>{
      const owner=await resolveOwner(query,slug);
      if(!reviewerId){
        fail(401,'Sign in to submit a review.');
      }

      if(owner===reviewerId){
        fail(403,'You cannot review your own business.');
      }

      await checkFrequency(query,'contractor_profile_review_submissions','reviewer_email',owner,address);
      const reviewId=randomUUID();
      await query(`
        INSERT INTO contractor_profile_review_submissions
        (contractor_id,id,reviewer_name,reviewer_email,rating,message,completion_date)
        VALUES (?,?,?,?,?,?,?)
      `,owner,reviewId,name,address,rating,message,completed);
      return {success:true,status:'pending'};
    });
  }

  async function messages(contractorId){
    ready();
    return run(`
      SELECT id,sender_name AS name,sender_email AS email,
      sender_phone AS phone,message,is_read AS isRead,
      created_at AS createdAt
      FROM contractor_profile_messages
      WHERE contractor_id=?
      ORDER BY created_at DESC,id DESC LIMIT 200
    `,contractorId);
  }

  async function markRead(contractorId,id){
    ready();
    const result=await run(`
      UPDATE contractor_profile_messages SET is_read=1
      WHERE contractor_id=? AND id=?
    `,contractorId,validateId(id));
    if(!result.affectedRows)fail(404,'Message unavailable.');
    return {success:true};
  }

  async function reviews(contractorId){
    ready();
    return run(`
      SELECT m.id,m.reviewer_name AS name,m.reviewer_email AS email,
      m.rating,m.message,DATE_FORMAT(m.completion_date,'%Y-%m-%d') AS completionDate,
      m.moderation_status AS status,m.created_at AS createdAt,
      m.moderated_at AS moderatedAt,
      COALESCE(r.business_reply,'') AS businessReply
      FROM contractor_profile_review_submissions m
      LEFT JOIN contractor_profile_reviews r
        ON r.contractor_id=m.contractor_id AND r.id=m.id
      WHERE m.contractor_id=?
      ORDER BY m.created_at DESC,m.id DESC LIMIT 200
    `,contractorId);
  }

  async function adminInbox(kind,options={}){
    ready();

    if(!['messages','reviews'].includes(kind)){
      fail(400,'Invalid inbox type.');
    }

    const offset=Math.max(0,Math.min(1000000,Number.parseInt(options.offset,10)||0));
    const limit=Math.max(1,Math.min(100,Number.parseInt(options.limit,10)||50));
    const contractorId=String(options.contractorId??'').trim();
    const search=String(options.search??'').trim().slice(0,150);
    const status=String(options.status??'').trim();
    const isMessage=kind==='messages';

    const table=isMessage
      ?'contractor_profile_messages'
      :'contractor_profile_review_submissions';

    const fields=isMessage
      ?'m.sender_name AS name,m.sender_email AS email,m.sender_phone AS phone,m.is_read AS isRead'
      :"m.reviewer_name AS name,m.reviewer_email AS email,m.rating,m.moderation_status AS status,DATE_FORMAT(m.completion_date,'%Y-%m-%d') AS completionDate,m.moderated_at AS moderatedAt,COALESCE(r.business_reply,'') AS businessReply";

    const conditions=['1=1'];
    const args=[];

    if(contractorId){
      if(!/^[a-f0-9]{64}$/.test(contractorId)){
        fail(400,'Invalid contractor.');
      }
      conditions.push('m.contractor_id=?');
      args.push(contractorId);
    }

    if(isMessage&&['read','unread'].includes(status)){
      conditions.push('m.is_read=?');
      args.push(status==='read'?1:0);
    }

    if(!isMessage&&['pending','approved','rejected'].includes(status)){
      conditions.push('m.moderation_status=?');
      args.push(status);
    }

    if(search){
      const nameColumn=isMessage?'sender_name':'reviewer_name';
      const emailColumn=isMessage?'sender_email':'reviewer_email';

      conditions.push(
        '(LOCATE(?,COALESCE(s.business_name,\'\'))>0 OR LOCATE(?,m.'+
        nameColumn+')>0 OR LOCATE(?,m.'+emailColumn+
        ')>0 OR LOCATE(?,m.message)>0)'
      );

      args.push(search,search,search,search);
    }

    const source=' FROM '+table+' m'+
      ' LEFT JOIN contractor_showcase_profiles s ON s.contractor_id=m.contractor_id'+
      ' LEFT JOIN contractor_public_profiles p ON p.contractor_id=m.contractor_id'+
      (isMessage?'':' LEFT JOIN contractor_profile_reviews r ON r.contractor_id=m.contractor_id AND r.id=m.id')+
      ' WHERE '+conditions.join(' AND ');

    const [total]=await run('SELECT COUNT(*) AS n'+source,...args);

    const items=await run(
      'SELECT m.id,m.contractor_id AS contractorId,'+
      "COALESCE(s.business_name,'Contractor') AS contractorName,"+
      'p.slug,m.message,m.created_at AS createdAt,'+fields+
      source+' ORDER BY m.created_at DESC,m.id DESC LIMIT '+limit+' OFFSET '+offset,
      ...args
    );

    return {
      items,
      total:Number(total.n),
      offset,
      limit,
      hasMore:offset+items.length<Number(total.n)
    };
  }

  async function adminCounts(){
    ready();

    const [[messages],[reviews]]=await Promise.all([
      run('SELECT COUNT(*) AS n FROM contractor_profile_messages WHERE is_read=0'),
      run("SELECT COUNT(*) AS n FROM contractor_profile_review_submissions WHERE moderation_status='pending'")
    ]);

    return {
      Messages:Number(messages.n),
      Reviews:Number(reviews.n)
    };
  }

  async function assertManualReview(contractorId,id){
    if(!enabled)return;
    const [submission]=await run(
      'SELECT id FROM contractor_profile_review_submissions WHERE contractor_id=? AND id=?',
      contractorId,validateId(id)
    );
    if(submission)fail(409,'Manage customer reviews through Review Submissions.');
  }


  async function replyToReview(contractorId,id,body){
    ready();
    id=validateId(id);

    if(typeof body?.businessReply !== 'string'){
      fail(400,'Enter a valid business reply.');
    }

    const reply=body.businessReply.trim();

    if(reply.length>3000){
      fail(400,'Business reply cannot exceed 3000 characters.');
    }

    return transaction(async(query)=>{
      const [submission]=await query(
        "SELECT id,moderation_status FROM contractor_profile_review_submissions WHERE contractor_id=? AND id=? FOR UPDATE",
        contractorId,id
      );

      if(!submission){
        fail(404,'Review unavailable.');
      }

      if(submission.moderation_status!=='approved'){
        fail(409,'Approve this review before replying.');
      }

      const [published]=await query(
        "SELECT id FROM contractor_profile_reviews WHERE contractor_id=? AND id=? AND published=1 FOR UPDATE",
        contractorId,id
      );

      if(!published){
        fail(404,'Published review unavailable.');
      }

      await query(
        "UPDATE contractor_profile_reviews SET business_reply=? WHERE contractor_id=? AND id=?",
        reply,contractorId,id
      );

      return {success:true,businessReply:reply};
    });
  }

  async function reviewLike(slug,id,userId,liked){
    ready();
    validateId(id);

    return transaction(async(query)=>{
      const owner=await resolveOwner(query,slug);
      return setReviewLike(query,owner,id,userId,liked);
    });
  }

  async function reviewLikeState(slug,id,userId=null){
    ready();
    validateId(id);

    return transaction(async(query)=>{
      const owner=await resolveOwner(query,slug);
      return getReviewLikeState(query,owner,id,userId);
    });
  }

  async function moderateReview(contractorId,id,status){
    validateId(id);
    if(!['approved','rejected'].includes(status)){
      fail(400,'Invalid moderation decision.');
    }
    return transaction(async(query)=>{
      const [review]=await query(`
        SELECT * FROM contractor_profile_review_submissions
        WHERE contractor_id=? AND id=? FOR UPDATE
      `,contractorId,id);
      if(!review)fail(404,'Review unavailable.');

      if(status==='approved'){
        await query(`
          INSERT INTO contractor_profile_reviews
          (contractor_id,id,reviewer_name,rating,message,business_reply,published)
          VALUES (?,?,?,?,?,'',1)
          ON DUPLICATE KEY UPDATE published=1
        `,contractorId,id,review.reviewer_name,review.rating,review.message);
      }else{
        await query(`
          UPDATE contractor_profile_reviews SET published=0
          WHERE contractor_id=? AND id=?
        `,contractorId,id);
      }

      await query(`
        UPDATE contractor_profile_review_submissions
        SET moderation_status=?,moderated_at=CURRENT_TIMESTAMP(6)
        WHERE contractor_id=? AND id=?
      `,status,contractorId,id);

      return {success:true,status};
    });
  }

  return {reviewLike,reviewLikeState,submitMessage,submitReview,messages,markRead,reviews,moderateReview,replyToReview,assertManualReview,adminInbox,adminCounts
  };
}