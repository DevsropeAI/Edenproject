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

  async function submitReview(slug,body){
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
      await checkFrequency(query,'contractor_profile_review_submissions','reviewer_email',owner,address);
      await query(`
        INSERT INTO contractor_profile_review_submissions
        (contractor_id,id,reviewer_name,reviewer_email,rating,message,completion_date)
        VALUES (?,?,?,?,?,?,?)
      `,owner,randomUUID(),name,address,rating,message,completed);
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
      SELECT id,reviewer_name AS name,reviewer_email AS email,
      rating,message,DATE_FORMAT(completion_date,'%Y-%m-%d') AS completionDate,
      moderation_status AS status,created_at AS createdAt,
      moderated_at AS moderatedAt
      FROM contractor_profile_review_submissions
      WHERE contractor_id=?
      ORDER BY created_at DESC,id DESC LIMIT 200
    `,contractorId);
  }

  async function assertManualReview(contractorId,id){
    if(!enabled)return;
    const [submission]=await run(
      'SELECT id FROM contractor_profile_review_submissions WHERE contractor_id=? AND id=?',
      contractorId,validateId(id)
    );
    if(submission)fail(409,'Manage customer reviews through Review Submissions.');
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

  return {
    submitMessage,submitReview,messages,markRead,reviews,moderateReview,assertManualReview
  };
}