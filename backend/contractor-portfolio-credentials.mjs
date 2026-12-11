import {randomUUID} from 'node:crypto';

const fail=(status,message)=>{
  throw Object.assign(Error(message),{status});
};

function field(value,label,max,required=false){
  if(typeof value!=='string'){
    fail(400,'Invalid '+label+'.');
  }

  const result=value.trim();

  if(result.length>max||(required&&!result)){
    fail(400,'Invalid '+label+'.');
  }

  return result;
}

function identifier(id){
  if(typeof id!=='string'||
     !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id)){
    fail(400,'Invalid credential identifier.');
  }

  return id;
}

export function validateCredential(body){
  const kind=body?.kind;

  if(!['credential','award','badge'].includes(kind)){
    fail(400,'Choose a credential type.');
  }

  const title=field(body.title,'title',180,true);
  const issuer=field(body.issuer??'','issuer',180);
  const description=field(body.description??'','description',3000);

  let publicLink=field(body.publicLink??'','public link',500);
  const issuedDate=body.issuedDate||null;

  if(publicLink){
    try{
      const url=new URL(publicLink);

      if(!['http:','https:'].includes(url.protocol)||
         url.username||url.password){
        throw Error('Invalid URL');
      }
    }catch{
      fail(400,'Enter a valid public website URL.');
    }
  }

  if(issuedDate!==null){
    if(typeof issuedDate!=='string'||
       !/^\d{4}-\d{2}-\d{2}$/.test(issuedDate)){
      fail(400,'Invalid issue date.');
    }

    const date=new Date(issuedDate+'T00:00:00Z');

    if(Number.isNaN(date.getTime())||
       date.toISOString().slice(0,10)!==issuedDate||
       issuedDate<'1000-01-01'){
      fail(400,'Invalid issue date.');
    }
  }

  return {
    kind,title,issuer,description,
    publicLink:publicLink||null,
    issuedDate
  };
}

export function createPortfolioCredentials({
  transaction,ensure
}){
  async function listCredentials(contractorId){
    return transaction(contractorId,async(ctx)=>{
      const credentials=await ctx.run(
        `SELECT id,kind,title,issuer,description,
         DATE_FORMAT(issued_date,'%Y-%m-%d') AS issuedDate,
         public_link AS publicLink,
         sort_order AS sortOrder
         FROM contractor_credentials
         WHERE contractor_id=?
         ORDER BY sort_order,created_at,id`,
        contractorId
      );

      return {credentials};
    });
  }

  async function owned(ctx,id){
    const item=await ctx.first(
      `SELECT id FROM contractor_credentials
       WHERE contractor_id=? AND id=?`,
      ctx.contractorId,identifier(id)
    );

    if(!item)fail(404,'Credential unavailable.');
  }

  async function saveCredential(contractorId,body,id=null){
    const value=validateCredential(body);

    return transaction(contractorId,async(ctx)=>{
      await ensure(ctx);

      const values=[
        value.kind,
        value.title,
        value.issuer,
        value.description,
        value.issuedDate,
        value.publicLink
      ];

      if(id){
        await owned(ctx,id);

        await ctx.run(
          `UPDATE contractor_credentials
           SET kind=?,title=?,issuer=?,description=?,
               issued_date=?,public_link=?
           WHERE contractor_id=? AND id=?`,
          ...values,contractorId,id
        );

      }else{
        const count=await ctx.first(
          `SELECT COUNT(*) AS n
           FROM contractor_credentials
           WHERE contractor_id=?`,
          contractorId
        );

        if(Number(count.n)>=100){
          fail(409,'Maximum 100 public credentials.');
        }

        id=randomUUID();

        await ctx.run(
          `INSERT INTO contractor_credentials
           (kind,title,issuer,description,issued_date,
            public_link,contractor_id,id)
           VALUES (?,?,?,?,?,?,?,?)`,
          ...values,contractorId,id
        );
      }

      return {id,...value};
    });
  }

  async function deleteCredential(contractorId,id){
    return transaction(contractorId,async(ctx)=>{
      await owned(ctx,id);

      await ctx.run(
        `DELETE FROM contractor_credentials
         WHERE contractor_id=? AND id=?`,
        contractorId,id
      );

      return {deleted:true};
    });
  }

  return {
    listCredentials,
    saveCredential,
    deleteCredential
  };
}