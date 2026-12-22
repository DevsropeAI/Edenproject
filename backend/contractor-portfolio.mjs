import {randomUUID} from 'node:crypto';
import {createProfileMedia} from './contractor-profile-media.mjs';
import {createPortfolioCredentials} from './contractor-portfolio-credentials.mjs';
import {
  ensureContractorPublicProfile
} from './contractor-public-profile-identity.mjs';

const fail=(status,message)=>{
  throw Object.assign(Error(message),{status});
};

function field(value,label,max,required=true){
  if(typeof value!=='string'){
    fail(400,'Invalid '+label+'.');
  }

  const text=value.trim();

  if((required&&!text)||text.length>max){
    fail(400,'Invalid '+label+'.');
  }

  return text;
}

function uuid(value){
  if(typeof value!=='string'||
    !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(value)){
    fail(400,'Invalid portfolio identifier.');
  }

  return value;
}

function order(value){
  if(value===undefined)return 0;

  if(!Number.isInteger(value)||
    value<0||value>100000){
    fail(400,'Invalid display order.');
  }

  return value;
}

export function validateCategory(body){
  return {
    name:field(body?.name,'category name',120),
    sortOrder:order(body?.sortOrder)
  };
}

export function validateProject(body){
  if(body?.published!==undefined&&
     typeof body.published!=='boolean'){
    fail(400,'Invalid publication status.');
  }

  return {
    name:field(body?.name,'project name',180),
    categoryId:uuid(body?.categoryId),
    description:field(
      body?.description??'',
      'project description',5000,false
    ),
    sortOrder:order(body?.sortOrder),
    published:body?.published===true
  };
}

export function createContractorPortfolio({
  db,
  enabled=false,slugHistoryEnabled=false
}){
  const ready=()=>{
    if(!enabled){
      fail(503,'Contractor portfolio is unavailable.');
    }
  };

  async function transaction(contractorId,work){
    ready();

    if(typeof contractorId!=='string'||
       !/^[a-f0-9]{64}$/.test(contractorId)){
      fail(400,'Invalid contractor.');
    }

    const c=await db.getConnection();

    try{
      await c.beginTransaction();

      const run=async(sql,...args)=>
        (await c.execute(sql,args))[0];

      const first=async(sql,...args)=>
        (await run(sql,...args))[0];

      const user=await first(
        'SELECT id,name FROM users WHERE id=? AND contractor=1 AND blocked=0 FOR UPDATE',
        contractorId
      );

      if(!user)fail(404,'Contractor unavailable.');

      const stored=await first(
        'SELECT details FROM contractor_profiles WHERE user_id=?',
        contractorId
      );

      if(!stored){
        fail(409,'Complete your business profile first.');
      }

      const profile=typeof stored.details==='string'
        ?JSON.parse(stored.details)
        :stored.details;

      const result=await work({
        run,first,profile,contractorId
      });

      await c.commit();

      return result;

    }catch(error){
      await c.rollback();

      if(error.code==='ER_DUP_ENTRY'){
        fail(409,'A portfolio record already exists.');
      }

      throw error;

    }finally{
      c.release();
    }
  }

  async function ensure(ctx){
    return ensureContractorPublicProfile(
      ctx.run,
      ctx.contractorId,
      ctx.profile.businessName,slugHistoryEnabled
    );
  }

  async function ownedCategory(ctx,id){
    const category=await ctx.first(
      'SELECT id FROM contractor_portfolio_categories WHERE contractor_id=? AND id=?',
      ctx.contractorId,uuid(id)
    );

    if(!category)fail(404,'Category unavailable.');

    return category;
  }

  async function ownedProject(ctx,id){
    const project=await ctx.first(
      'SELECT id FROM contractor_projects WHERE contractor_id=? AND id=?',
      ctx.contractorId,uuid(id)
    );

    if(!project)fail(404,'Project unavailable.');

    return project;
  }

  async function list(contractorId){
    return transaction(contractorId,async(ctx)=>{
      const {run,first}=ctx;

      const identity=await first(
        `SELECT slug,published,show_phone,show_address
         FROM contractor_public_profiles
         WHERE contractor_id=?`,
        contractorId
      );

      if(!identity){
        return {
          publicProfile:null,
          categories:[],
          projects:[]
        };
      }

      const categories=await run(
        `SELECT id,name,sort_order AS sortOrder
         FROM contractor_portfolio_categories
         WHERE contractor_id=?
         ORDER BY sort_order,name,id`,
        contractorId
      );

      const projects=await run(
        `SELECT id,category_id AS categoryId,
         name,description,sort_order AS sortOrder,
         published,created_at AS createdAt,
         updated_at AS updatedAt
         FROM contractor_projects
         WHERE contractor_id=?
         ORDER BY sort_order,created_at DESC,id`,
        contractorId
      );

      return {
        publicProfile:{
          slug:identity.slug,
          published:Boolean(identity.published),
          showPhone:Boolean(identity.show_phone),
          showAddress:Boolean(identity.show_address)
        },
        categories,
        projects:projects.map(project=>({
          ...project,
          published:Boolean(project.published)
        }))
      };
    });
  }

  async function saveCategory(contractorId,body,id=null){
    const value=validateCategory(body);

    return transaction(contractorId,async(ctx)=>{
      await ensure(ctx);

      if(id!==null){
        await ownedCategory(ctx,id);

        await ctx.run(
          `UPDATE contractor_portfolio_categories
           SET name=?,sort_order=?
           WHERE contractor_id=? AND id=?`,
          value.name,value.sortOrder,
          contractorId,id
        );

      }else{
        const count=await ctx.first(
          'SELECT COUNT(*) AS n FROM contractor_portfolio_categories WHERE contractor_id=?',
          contractorId
        );

        if(Number(count.n)>=100){
          fail(400,'Maximum 100 portfolio categories.');
        }

        id=randomUUID();

        await ctx.run(
          `INSERT INTO contractor_portfolio_categories
           (id,contractor_id,name,sort_order)
           VALUES (?,?,?,?)`,
          id,contractorId,
          value.name,value.sortOrder
        );
      }

      return {id,...value};
    });
  }

  async function saveProject(contractorId,body,id=null){
    const value=validateProject(body);

    return transaction(contractorId,async(ctx)=>{
      await ensure(ctx);
      await ownedCategory(ctx,value.categoryId);

      const values=[
        value.categoryId,
        value.name,
        value.description,
        value.sortOrder,
        Number(value.published)
      ];

      if(id!==null){
        await ownedProject(ctx,id);

        await ctx.run(
          `UPDATE contractor_projects
           SET category_id=?,name=?,description=?,
               sort_order=?,published=?
           WHERE contractor_id=? AND id=?`,
          ...values,contractorId,id
        );

      }else{
        const count=await ctx.first(
          'SELECT COUNT(*) AS n FROM contractor_projects WHERE contractor_id=?',
          contractorId
        );

        if(Number(count.n)>=500){
          fail(400,'Maximum 500 portfolio projects.');
        }

        id=randomUUID();

        await ctx.run(
          `INSERT INTO contractor_projects
           (category_id,name,description,sort_order,
            published,contractor_id,id)
           VALUES (?,?,?,?,?,?,?)`,
          ...values,contractorId,id
        );
      }

      return {id,...value};
    });
  }

  async function deleteCategory(contractorId,id){
    return transaction(contractorId,async(ctx)=>{
      await ownedCategory(ctx,id);

      const project=await ctx.first(
        `SELECT id FROM contractor_projects
         WHERE contractor_id=? AND category_id=?
         LIMIT 1`,
        contractorId,id
      );

      if(project){
        fail(409,
          'Move the projects to another category first.'
        );
      }

      await ctx.run(
        `DELETE FROM contractor_portfolio_categories
         WHERE contractor_id=? AND id=?`,
        contractorId,id
      );

      return {deleted:true};
    });
  }

  async function deleteProject(contractorId,id){
    return transaction(contractorId,async(ctx)=>{
      await ownedProject(ctx,id);

      const media=await ctx.first(
        `SELECT id FROM contractor_portfolio_media
         WHERE contractor_id=? AND project_id=?
         LIMIT 1`,
        contractorId,id
      );

      if(media){
        fail(409,
          'Remove the project media before deleting the project.'
        );
      }

      await ctx.run(
        `DELETE FROM contractor_projects
         WHERE contractor_id=? AND id=?`,
        contractorId,id
      );

      return {deleted:true};
    });
  }

  return {
    list,
    saveCategory,
    saveProject,
    deleteCategory,
    ...createPortfolioCredentials({transaction,ensure}),
    ...createProfileMedia({transaction,ensure,ownedProject}),
    deleteProject
  };
}
