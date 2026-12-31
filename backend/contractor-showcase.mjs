// Houzz-style contractor showcase (migration 011), edited from the admin
// Add/Edit Subcontractor page. All rows are stored against the contractor's
// users.id. Files are written outside the database.
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {randomUUID} from 'node:crypto';
import {decodeImage} from './contractor-profile-media.mjs';
import {image as validateLogo} from './marketplace.mjs';
import {ensureContractorPublicProfile} from './contractor-public-profile-identity.mjs';
import {validContractorSlug} from './contractor-public-slug.mjs';
import {syncProjectServices} from './project-service-sync.mjs';

const fail=(status,message)=>{
  throw Object.assign(Error(message),{status});
};

const maxVideoBytes=10*1024*1024;
const maxGroupFiles=50;
const maxContractorFiles=2000;
const maxContractorBytes=1024*1024*1024;
const chunkLength=240000;
const maxChunks=Math.ceil(Math.ceil(maxVideoBytes/3)*4/chunkLength);

const directory=path.resolve(
  process.env.QC_SHOWCASE_MEDIA_DIR||
  path.join(os.homedir(),'QualityCopilot-private-media','showcase')
);
const uploadDirectory=path.join(directory,'pending-uploads');
let nextUploadCleanup=0;

async function cleanOldUploadParts(){
  const now=Date.now();
  if(now<nextUploadCleanup)return;
  nextUploadCleanup=now+60*60_000;
  const names=await fs.readdir(uploadDirectory).catch(()=>[]);
  for(const name of names){
    if(!/^[a-f0-9]{64}-[a-f0-9-]{36}-\d+$/.test(name))continue;
    const file=path.join(uploadDirectory,name);
    const info=await fs.stat(file).catch(()=>null);
    if(info&&now-info.mtimeMs>24*60*60_000)await fs.unlink(file).catch(()=>{});
  }
}

function filename(key){
  if(!/^[a-f0-9-]{36}\.(jpg|png|webp|mp4|mov|webm)$/.test(key)){
    fail(404,'Media unavailable.');
  }
  return path.join(directory,key);
}

// ---------- validation ----------

export function text(value,label,max,required=true){
  if(value===undefined||value===null)value='';
  if(typeof value!=='string')fail(400,'Invalid '+label+'.');
  const result=value.trim();
  if(required&&!result)fail(400,'Enter the '+label+'.');
  if(result.length>max)fail(400,'The '+label+' is too long (maximum '+max+' characters).');
  return result;
}

export function link(value,label){
  const result=text(value,label,500,false);
  if(!result)return '';
  let url;
  try{url=new URL(result);}catch{fail(400,'Enter a valid '+label+' starting with https://.');}
  if(!['http:','https:'].includes(url.protocol)||url.username||url.password){
    fail(400,'Enter a valid '+label+' starting with https://.');
  }
  return url.href;
}

export function phone(value){
  const result=text(value,'phone number',35,false);
  if(result&&(!/^\+?[0-9][0-9 ()-]*$/.test(result)||
    !/^\d{7,15}$/.test(result.replace(/\D/g,'')))){
    fail(400,'Enter a valid phone number with 7 to 15 digits.');
  }
  return result;
}

function uuid(value,label='identifier'){
  if(typeof value!=='string'||
    !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(value)){
    fail(400,'Invalid '+label+'.');
  }
  return value;
}

export function validateProfile(body){
  const others=body?.otherSocialLinks??[];
  if(!Array.isArray(others)||others.length>10){
    fail(400,'Add up to 10 other social media links.');
  }
  const mainServiceIds=body?.mainServiceIds;
  if(mainServiceIds!==undefined&&(
    !Array.isArray(mainServiceIds)||!mainServiceIds.length||mainServiceIds.length>50||
    mainServiceIds.some(id=>typeof id!=='string'||!id||id.length>20)||
    new Set(mainServiceIds).size!==mainServiceIds.length
  )){
    fail(400,'Choose at least one main service.');
  }
  return {
    mainServiceIds,
    business_name:text(body?.businessName,'business name',160),
    business_category:text(body?.businessCategory,'business category',120,false),
    about:text(body?.about,'about us description',5000,false),
    phone:phone(body?.phone),
    website_url:link(body?.websiteUrl,'website URL'),
    business_address:text(body?.businessAddress,'business address',500,false),
    facebook_url:link(body?.facebookUrl,'Facebook URL'),
    instagram_url:link(body?.instagramUrl,'Instagram URL'),
    x_url:link(body?.xUrl,'X (Twitter) URL'),
    other_social_links:others.map(item=>({
      label:text(item?.label,'social media name',60,false),
      url:link(item?.url,'social media URL')
    })).filter(item=>item.url)
  };
}

export function validateNames(body,label){
  const names=body?.names;
  if(!Array.isArray(names)||names.length>100){
    fail(400,'Add up to 100 '+label+'.');
  }
  const seen=new Set();
  const result=[];
  for(const value of names){
    const name=text(value,label.replace(/s$/,'')+' name',160,false);
    if(!name||seen.has(name.toLowerCase()))continue;
    seen.add(name.toLowerCase());
    result.push(name);
  }
  return result;
}

// Each editable list. columns maps API fields to table columns.
export const entities={
  projects:{
    table:'contractor_showcase_projects',max:500,label:'project',
    select:'id,name,sort_order AS sortOrder',
    validate:body=>({name:text(body?.name,'project name',180)}),
    media:['project_cover','project_image','project_video']
  },
  videos:{
    table:'contractor_showcase_videos',max:200,label:'video',
    select:'id,title,video_url AS videoUrl,sort_order AS sortOrder',
    validate:body=>({
      title:text(body?.title,'video title',180),
      video_url:link(body?.videoUrl,'video URL')
    }),
    media:['video_file','video_thumbnail']
  },
  awards:{
    table:'contractor_showcase_awards',max:200,label:'award',
    select:'id,name,sort_order AS sortOrder',
    validate:body=>({name:text(body?.name,'award name',180)}),
    media:['award_image']
  },
  credentials:{
    table:'contractor_showcase_credentials',max:200,label:'credential',
    select:'id,name,sort_order AS sortOrder',
    validate:body=>({name:text(body?.name,'credential name',180)}),
    media:['credential_badge']
  },
  ideabooks:{
    table:'contractor_showcase_ideabooks',max:200,label:'ideabook',
    select:'id,name,sort_order AS sortOrder',
    validate:body=>({name:text(body?.name,'ideabook name',180)}),
    media:['ideabook_cover','ideabook_image']
  }
};

// Which entity each media field belongs to and what it accepts.
export const ownerTypes={
  cover_photo:{entity:null,single:false,kind:'image'},
  project_cover:{entity:'projects',single:true,kind:'image'},
  project_image:{entity:'projects',single:false,kind:'image'},
  project_video:{entity:'projects',single:false,kind:'video'},
  video_file:{entity:'videos',single:true,kind:'video'},
  video_thumbnail:{entity:'videos',single:true,kind:'image'},
  credential_badge:{entity:'credentials',single:true,kind:'image'},
  award_image:{entity:'awards',single:true,kind:'image'},
  ideabook_cover:{entity:'ideabooks',single:true,kind:'image'},
  ideabook_image:{entity:'ideabooks',single:false,kind:'image'}
};

export function decodeVideo(value){
  if(typeof value!=='string'||!value||
     value.length>Math.ceil(maxVideoBytes/3)*4||
     !/^[A-Za-z0-9+/]+={0,2}$/.test(value)){
    fail(400,'Choose an MP4, MOV or WebM video up to 10 MB.');
  }
  const bytes=Buffer.from(value,'base64');
  if(!bytes.length||bytes.length>maxVideoBytes){
    fail(400,'Choose an MP4, MOV or WebM video up to 10 MB.');
  }
  if(bytes.subarray(4,8).toString('latin1')==='ftyp'){
    const brand=bytes.subarray(8,12).toString('latin1');
    return brand==='qt  '
      ?{bytes,extension:'mov',mimeType:'video/quicktime'}
      :{bytes,extension:'mp4',mimeType:'video/mp4'};
  }
  if(bytes.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3]))){
    return {bytes,extension:'webm',mimeType:'video/webm'};
  }
  fail(400,'Use an MP4, MOV or WebM video.');
}

function logoMime(data){
  const bytes=Buffer.from(data.slice(0,24),'base64');
  if(bytes[0]===0xff&&bytes[1]===0xd8)return 'image/jpeg';
  if(bytes[0]===0x89&&bytes[1]===0x50)return 'image/png';
  return 'image/webp';
}

const parseJson=value=>typeof value==='string'?JSON.parse(value):value;

export function projectYoutubeIds(links){
  if(!Array.isArray(links)||links.length>12)fail(400,'Enter up to 12 YouTube links.');
  return [...new Set(links.map(link=>{
    let url;
    try{url=new URL(link);}catch{fail(400,'Enter a valid YouTube video link.');}
    const [,section,segment]=url.pathname.split('/');
    const hosts=['youtube.com','www.youtube.com','m.youtube.com','www.youtube-nocookie.com','youtube-nocookie.com'];
    const id=url.hostname==='youtu.be'?section:
      hosts.includes(url.hostname)?(section==='watch'?url.searchParams.get('v'):
        ['shorts','embed','live'].includes(section)?segment:null):null;
    if(!['http:','https:'].includes(url.protocol)||url.username||url.password||
      !id||!/^[A-Za-z0-9_-]{11}$/.test(id))fail(400,'Enter a valid YouTube video link.');
    return id;
  }))];
}

export function projectDriveUrls(links){
  if(!Array.isArray(links)||links.length>12)fail(400,'Enter up to 12 Google Drive video links.');
  const urls=new Map();
  for(const link of links){
    let url;
    try{url=new URL(link);}catch{fail(400,'Enter a Google Drive video file link.');}
    const id=url.pathname.match(/^\/file\/d\/([A-Za-z0-9_-]+)(?:\/(?:view|preview|edit))?\/?$/)?.[1]??
      (url.pathname==='/open'||url.pathname==='/uc'?url.searchParams.get('id'):null);
    const key=url.searchParams.get('resourcekey');
    if(url.protocol!=='https:'||url.hostname!=='drive.google.com'||url.port||url.username||url.password||
      !id||!/^[A-Za-z0-9_-]{10,200}$/.test(id)||(key!==null&&!/^[A-Za-z0-9_-]{1,200}$/.test(key))){
      fail(400,'Enter a Google Drive video file link.');
    }
    const share='https://drive.google.com/file/d/'+id+'/view'+(key?'?resourcekey='+key:'');
    if(!urls.has(id)||key)urls.set(id,share);
  }
  return [...urls.values()];
}

export function createContractorShowcase({db,enabled=false,reviewsEnabled=false,projectTagsEnabled=false,projectPhotoTitlesEnabled=false,projectYoutubeEnabled=false,projectDriveEnabled=false,listCategoriesEnabled=false,slugHistoryEnabled=false}){
  async function listCategories(run,contractorId){
    if(!listCategoriesEnabled)return [];
    const rows=await run(`SELECT id,name,project_ids AS projectIds,featured_keys AS featuredKeys
      FROM contractor_list_categories WHERE contractor_id=? ORDER BY created_at,id`,contractorId);
    if(rows.length){
      const selected=await run('SELECT category_id AS categoryId FROM contractor_featured_list_category WHERE contractor_id=?',contractorId);
      const index=rows.findIndex(row=>row.id===selected[0]?.categoryId);
      if(index>0)rows.unshift(...rows.splice(index,1));
    }
    return rows.map((row,index)=>({...row,isFeatured:index===0,projectIds:parseJson(row.projectIds),featuredKeys:parseJson(row.featuredKeys)}));
  }

  async function saveListCategory(contractorId,body,id=null){
    if(!listCategoriesEnabled)fail(503,'List categories require migration 026.');
    if(body?.setFeatured===true){
      if(!id)fail(400,'Choose an existing list category.');
      uuid(id,'list category');
      return transaction(contractorId,async ctx=>{
        const categories=await listCategories(ctx.run,contractorId);
        if(!categories.some(category=>category.id===id))fail(404,'List category unavailable.');
        await ctx.run(`INSERT INTO contractor_featured_list_category (contractor_id,category_id)
          VALUES (?,?) ON DUPLICATE KEY UPDATE category_id=VALUES(category_id)`,contractorId,id);
        return {id,isFeatured:true};
      });
    }
    const name=text(body?.name,'list category name',120);
    const {projectIds,featuredKeys=[]}=body;
    if(!Array.isArray(projectIds)||!projectIds.length||projectIds.length>entities.projects.max||
      new Set(projectIds).size!==projectIds.length)fail(400,'Choose the projects for this list.');
    projectIds.forEach(projectId=>uuid(projectId,'project'));
    if(!Array.isArray(featuredKeys)||featuredKeys.length>4||new Set(featuredKeys).size!==featuredKeys.length||
      featuredKeys.some(key=>typeof key!=='string'||key.length>260)){
      fail(400,'Choose up to four distinct featured photos or videos.');
    }
    return transaction(contractorId,async ctx=>{
      const categories=await listCategories(ctx.run,contractorId);
      if(id&&!categories.some(category=>category.id===id))fail(404,'List category unavailable.');
      const {projects}=await loadEntities(ctx.run,contractorId);
      if(projectIds.some(projectId=>!projects.some(project=>project.id===projectId)))fail(400,'Choose projects from this contractor.');
      if(featuredKeys.length){
        const selected=new Set(projectIds);
        const media=await ctx.run(`SELECT id,owner_id AS projectId FROM contractor_showcase_media
          WHERE contractor_id=? AND owner_type IN ('project_cover','project_image','project_video')`,contractorId);
        const keys=new Set(media.filter(item=>selected.has(item.projectId)).map(item=>item.projectId+':media:'+item.id));
        for(const project of projects.filter(project=>selected.has(project.id))){
          for(const video of project.youtubeIds??[])keys.add(project.id+':youtube:'+video);
          for(const url of project.driveVideoUrls??[])keys.add(project.id+':drive:'+new URL(url).pathname.split('/')[3]);
        }
        if(featuredKeys.some(key=>!keys.has(key)))fail(400,'Choose featured photos or videos from the selected projects.');
      }
      if(id){
        await ctx.run('UPDATE contractor_list_categories SET name=?,project_ids=?,featured_keys=? WHERE contractor_id=? AND id=?',
          name,JSON.stringify(projectIds),JSON.stringify(featuredKeys),contractorId,id);
      }else{
        id=randomUUID();
        await ctx.run('INSERT INTO contractor_list_categories (id,contractor_id,name,project_ids,featured_keys) VALUES (?,?,?,?,?)',
          id,contractorId,name,JSON.stringify(projectIds),JSON.stringify(featuredKeys));
      }
      return {id};
    });
  }

  async function deleteListCategory(contractorId,id){
    if(!listCategoriesEnabled)fail(503,'List categories require migration 026.');
    return transaction(contractorId,async ctx=>{
      await ctx.run('DELETE FROM contractor_list_categories WHERE contractor_id=? AND id=?',contractorId,uuid(id));
      await ctx.run('DELETE FROM contractor_featured_list_category WHERE contractor_id=? AND category_id=?',contractorId,id);
      return {deleted:true};
    });
  }
  async function loadEntities(run, contractorId, kinds=Object.keys(entities)) {
    const lists = {};
    for (const kind of kinds) {
      const config=entities[kind];
      const withTags = kind === 'projects' && projectTagsEnabled;
      const rows = await run(
        'SELECT ' + config.select + (withTags ? ',tags' : '') +
        (kind==='projects'&&projectYoutubeEnabled?',youtube_ids AS youtubeIds':'')+
        (kind==='projects'&&projectDriveEnabled?',drive_video_urls AS driveVideoUrls':'')+' FROM ' + config.table +
        ' WHERE contractor_id=? ORDER BY sort_order,created_at,id', contractorId
      );
      lists[kind] = kind === 'projects'
        ? rows.map(row => ({...row, tags: parseJson(row.tags) ?? [],
          ...(projectYoutubeEnabled?{youtubeIds:parseJson(row.youtubeIds)??[]}:{}),
          ...(projectDriveEnabled?{driveVideoUrls:parseJson(row.driveVideoUrls)??[]}:{}),
        }))
        : rows;
    }
    return lists;
  }

  async function profileReviews(run,contractorId,publicOnly=false){
    if(!reviewsEnabled)return [];
    return run(
      `SELECT id,reviewer_name AS reviewerName,rating,message,business_reply AS businessReply,published,DATE_FORMAT(created_at,'%Y-%m-%d') AS createdAt,
       (SELECT COUNT(*) FROM contractor_review_likes l
        WHERE l.contractor_id=contractor_profile_reviews.contractor_id
        AND l.review_id=contractor_profile_reviews.id) AS likeCount
       FROM contractor_profile_reviews WHERE contractor_id=?${publicOnly?' AND published=1':''}
       ORDER BY created_at DESC,id DESC`,contractorId
    );
  }

  async function saveReview(contractorId,id,body){
    if(!reviewsEnabled)fail(503,'Contractor reviews require migration 020.');
    uuid(id,'review');
    const reviewerName=text(body?.reviewerName,'reviewer name',120);
    const message=text(body?.message,'review message',3000);
    const businessReply=text(body?.businessReply,'business reply',3000,false);
    const rating=body?.rating??null;
    if(rating!==null&&(!Number.isInteger(rating)||rating<1||rating>5))fail(400,'Choose a rating from 1 to 5 stars.');
    if(typeof body?.published!=='boolean')fail(400,'Choose the review visibility.');
    return transaction(contractorId,async({run})=>{
      const fields=[reviewerName,rating,message,businessReply,Number(body.published)];
      await run(
        `INSERT INTO contractor_profile_reviews (contractor_id,id,reviewer_name,rating,message,business_reply,published)
         VALUES (?,?,?,?,?,?,?)
         ON DUPLICATE KEY UPDATE reviewer_name=?,rating=?,message=?,business_reply=?,published=?`,
        contractorId,id,...fields,...fields
      );
      return {saved:true,id};
    });
  }

  async function deleteReview(contractorId,id){
    if(!reviewsEnabled)fail(503,'Contractor reviews require migration 020.');
    uuid(id,'review');
    return transaction(contractorId,async({run})=>{
      await run('DELETE FROM contractor_profile_reviews WHERE contractor_id=? AND id=?',contractorId,id);
      return {deleted:true};
    });
  }

  async function transaction(contractorId,work,{lock=true}={}){
    if(!enabled)fail(503,'The contractor showcase needs migration 011.');
    if(typeof contractorId!=='string'||!/^[a-f0-9]{64}$/.test(contractorId)){
      fail(400,'Invalid contractor.');
    }

    const c=await db.getConnection();
    try{
      await c.beginTransaction();
      const run=async(sql,...args)=>(await c.execute(sql,args))[0];
      const first=async(sql,...args)=>(await run(sql,...args))[0];

      const user=await first(
        'SELECT id,name,phone,service,email FROM users WHERE id=? AND contractor=1'+(lock?' FOR UPDATE':''),
        contractorId
      );
      if(!user)fail(404,'Contractor unavailable.');

      const stored=await first(
        'SELECT details FROM contractor_profiles WHERE user_id=?',
        contractorId
      );
      const registration=stored?parseJson(stored.details)??{}:{};

      const cleanup=[];
      const result=await work({run,first,user,registration,contractorId,cleanup});
      await c.commit();

      for(const key of cleanup){
        await fs.unlink(filename(key)).catch(error=>{
          if(error.code!=='ENOENT')console.warn('Showcase file cleanup required.');
        });
      }
      return result;
    }catch(error){
      await c.rollback();
      throw error;
    }finally{
      c.release();
    }
  }

  // Values taken from the registration questionnaire, used until the
  // admin saves the showcase for the first time.
  async function defaults(ctx){
    const r=ctx.registration;
    const safe=(value)=>{try{return link(value,'link');}catch{return '';}};
    const services=await ctx.run(
      `SELECT title FROM services s WHERE s.title=? OR EXISTS (
         SELECT 1 FROM contractor_services c
         WHERE c.user_id=? AND c.service_id=s.id)
       ORDER BY s.title`,
      ctx.user.service,ctx.contractorId
    );
    let subservices=[];
    try{
      subservices=await ctx.run(
        `SELECT s.name FROM contractor_subservice_selections c
         JOIN contractor_subservices s ON s.id=c.subservice_id
         WHERE c.user_id=? ORDER BY s.name`,
        ctx.contractorId
      );
    }catch{subservices=[];}
    const others=[['LinkedIn',r.linkedin],['Other',r.otherSocial]]
      .map(([label,url])=>({label,url:safe(url)})).filter(item=>item.url);

    return {
      profile:{
        businessName:String(r.businessName||ctx.user.name||'').slice(0,160),
        businessCategory:await (async()=>{
          const {options,selected}=await mainServices(ctx);
          return options.filter(item=>selected.includes(item.id))
            .map(item=>item.title).join(', ').slice(0,120);
        })(),
        about:String(r.businessDescription||'').slice(0,5000),
        phone:String(ctx.user.phone||'').slice(0,35),
        websiteUrl:safe(r.website),
        businessAddress:String(r.address||'').slice(0,500),
        facebookUrl:safe(r.facebook),
        instagramUrl:safe(r.instagram),
        xUrl:'',
        otherSocialLinks:others
      },
      services:[...new Set([...services.map(row=>row.title),...subservices.map(row=>row.name)])]
        .filter(Boolean).map(name=>String(name).slice(0,160)),
      areas:(Array.isArray(r.areas)?r.areas:[])
        .map(area=>[area.city,area.state,area.country].filter(Boolean).join(', ').slice(0,160))
        .filter(Boolean)
    };
  }

  async function replaceNames(ctx,table,names){
    await ctx.run('DELETE FROM '+table+' WHERE contractor_id=?',ctx.contractorId);
    let index=0;
    for(const name of names){
      await ctx.run(
        'INSERT INTO '+table+' (id,contractor_id,name,sort_order) VALUES (?,?,?,?)',
        randomUUID(),ctx.contractorId,name,index++
      );
    }
  }

  // Creates the showcase row (prefilled from registration) on first write.
  async function ensure(ctx,businessName){
    const existing=await ctx.first(
      'SELECT contractor_id FROM contractor_showcase_profiles WHERE contractor_id=? FOR UPDATE',
      ctx.contractorId
    );
    if(existing)return;
    const initial=await defaults(ctx);
    const value=validateProfile({
      ...initial.profile,
      businessName:initial.profile.businessName||'Contractor'
    });
    await ctx.run(
      `INSERT INTO contractor_showcase_profiles
       (contractor_id,business_name,business_category,about,phone,website_url,
        business_address,facebook_url,instagram_url,x_url,other_social_links)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      ctx.contractorId,value.business_name,value.business_category,value.about,
      value.phone,value.website_url,value.business_address,value.facebook_url,
      value.instagram_url,value.x_url,JSON.stringify(value.other_social_links)
    );
    await replaceNames(ctx,'contractor_showcase_services',initial.services);
    await replaceNames(ctx,'contractor_showcase_areas',initial.areas);
    await ensureContractorPublicProfile(ctx.run,ctx.contractorId,businessName??value.business_name,slugHistoryEnabled);
  }

  async function saveSlug(contractorId,body){
    if(!slugHistoryEnabled)fail(503,'Public URL editing requires migration 027.');
    const slug=typeof body?.slug==='string'?body.slug.trim().toLowerCase():'';
    if(!validContractorSlug(slug))fail(400,'Use letters, numbers and single hyphens for the public URL.');
    return transaction(contractorId,async(ctx)=>{
      const current=await ctx.first('SELECT slug FROM contractor_public_profiles WHERE contractor_id=?',contractorId);
      if(!current)fail(404,'Save the contractor profile before editing its public URL.');
      if(current.slug===slug)return {slug};
      try{
        await ctx.run('INSERT INTO contractor_profile_slugs (slug,contractor_id) VALUES (?,?)',slug,contractorId);
      }catch(error){
        if(error.code==='ER_DUP_ENTRY')fail(409,'That public URL is already in use or reserved by a previous link.');
        throw error;
      }
      await ctx.run('UPDATE contractor_public_profiles SET slug=?,version=version+1 WHERE contractor_id=?',slug,contractorId);
      return {slug};
    });
  }

  async function owned(ctx,kind,id){
    const row=await ctx.first(
      'SELECT id FROM '+entities[kind].table+' WHERE contractor_id=? AND id=?',
      ctx.contractorId,uuid(id)
    );
    if(!row)fail(404,entities[kind].label[0].toUpperCase()+entities[kind].label.slice(1)+' unavailable.');
    return row;
  }

  // Main services are the account's primary service (users.service) plus
  // its additional services (contractor_services), chosen from the
  // services catalog managed in the admin Services section.
  async function mainServices(ctx){
    const options=await ctx.run('SELECT id,title FROM services WHERE active=1 ORDER BY title');
    let additional=[];
    try{
      additional=(await ctx.run(
        'SELECT service_id FROM contractor_services WHERE user_id=?',ctx.contractorId
      )).map(row=>row.service_id);
    }catch{additional=[];}
    const primary=options.find(item=>
      item.title.toLowerCase()===String(ctx.user.service??'').toLowerCase()
    );
    const selected=[...new Set([primary?.id,...additional].filter(id=>
      options.some(item=>item.id===id)
    ))];
    return {options,selected};
  }

  async function saveMainServices(ctx,ids){
    const options=await ctx.run('SELECT id,title FROM services WHERE active=1');
    const chosen=ids.map(id=>options.find(item=>item.id===id));
    if(chosen.some(item=>!item))fail(400,'A selected main service is unavailable.');
    await ctx.run('UPDATE users SET service=? WHERE id=?',chosen[0].title.slice(0,80),ctx.contractorId);
    await ctx.run('DELETE FROM contractor_services WHERE user_id=?',ctx.contractorId);
    for(const item of chosen.slice(1)){
      await ctx.run(
        'INSERT INTO contractor_services (user_id,service_id) VALUES (?,?)',
        ctx.contractorId,item.id
      );
    }
    return chosen.map(item=>item.title).join(', ').slice(0,120);
  }

  async function stats(ctx){
    const id=ctx.contractorId;
    const count=async(sql)=>Number((await ctx.first(sql,id)).n);
    return {
      totalProjects:await count('SELECT COUNT(*) AS n FROM contractor_showcase_projects WHERE contractor_id=?'),
      totalVideos:
        await count('SELECT COUNT(*) AS n FROM contractor_showcase_videos WHERE contractor_id=?')+
        await count("SELECT COUNT(*) AS n FROM contractor_showcase_media WHERE contractor_id=? AND owner_type='project_video'"),
      totalIdeabooks:await count('SELECT COUNT(*) AS n FROM contractor_showcase_ideabooks WHERE contractor_id=?'),
      totalFollowers:await count('SELECT COUNT(*) AS n FROM contractor_showcase_followers WHERE contractor_id=?')
    };
  }

  async function get(contractorId,section='all'){
    const all=section==='all';
    const kinds=all?Object.keys(entities):section==='profile'?['videos']:section==='list-categories'?['projects']:Object.hasOwn(entities,section)?[section]:[];
    const types=Object.keys(ownerTypes).filter(type=>all||type==='cover_photo'||kinds.includes(ownerTypes[type].entity));
    return transaction(contractorId,async(ctx)=>{
      const id=contractorId;
      const row=await ctx.first(
        'SELECT * FROM contractor_showcase_profiles WHERE contractor_id=?',id
      );
      const initial=row?null:await defaults(ctx);
      const profile=row?{
        mainVideoId:row.main_video_id??'',
        coverMode:row.cover_mode==='photo'?'photo':'slider',
        businessName:row.business_name,
        businessCategory:row.business_category,
        about:row.about,
        phone:row.phone,
        websiteUrl:row.website_url,
        businessAddress:row.business_address,
        facebookUrl:row.facebook_url,
        instagramUrl:row.instagram_url,
        xUrl:row.x_url,
        otherSocialLinks:parseJson(row.other_social_links)??[]
      }:initial.profile;

      const lists=await loadEntities(ctx.run,id,kinds);
      const names=async(table)=>(await ctx.run(
        'SELECT name FROM '+table+' WHERE contractor_id=? ORDER BY sort_order,created_at',id
      )).map(item=>item.name);

      const media=(await ctx.run(
        `SELECT id,owner_type AS ownerType,owner_id AS ownerId,
         media_type AS mediaType,mime_type AS mimeType,
         size_bytes AS sizeBytes,sort_order AS sortOrder${projectPhotoTitlesEnabled?',photo_title AS photoTitle':''}
         FROM contractor_showcase_media WHERE contractor_id=?
         AND owner_type IN (`+types.map(()=>'?').join(',')+`)
         ORDER BY sort_order,created_at,id`,id,...types
      )).map(item=>({...item,sizeBytes:Number(item.sizeBytes)}));

      for(const ideabook of lists.ideabooks??[]){
        ideabook.imageCount=media.filter(item=>
          item.ownerId===ideabook.id&&item.ownerType==='ideabook_image'
        ).length;
      }

      const logo=await ctx.first(
        "SELECT 1 AS present FROM account_images WHERE user_id=? AND kind='profile'",id
      );
      let publicProfile=null;
      try{
        const identity=await ctx.first(
          'SELECT slug,published,show_phone,show_address FROM contractor_public_profiles WHERE contractor_id=?',id
        );
        if(identity)publicProfile={
          slug:identity.slug,
          published:Boolean(identity.published),
          showPhone:Boolean(identity.show_phone),
          showAddress:Boolean(identity.show_address)
        };
      }catch{publicProfile=null;}

      return {
        saved:Boolean(row),
        hasRegistration:Object.keys(ctx.registration).length>0,
        supportsZipImport:true,
        supportsAddOnlyImport:true,
        supportsListCategories:listCategoriesEnabled,
        supportsSlugEditing:slugHistoryEnabled,
        ...(section==='profile'?{account:{name:ctx.user.name,email:ctx.user.email,phone:ctx.user.phone}}:{}),
        ...(all||section==='list-categories'?{listCategories:await listCategories(ctx.run,id)}:{}),
        profile,
        hasLogo:Boolean(logo),
        mainServices:await mainServices(ctx),
        ...(all||section==='services'?{services:row?await names('contractor_showcase_services'):initial.services}:{}),
        ...(all||section==='areas'?{areas:row?await names('contractor_showcase_areas'):initial.areas}:{}),
        ...lists,
        ...(all||section==='reviews'?{reviews:await profileReviews(ctx.run,id)}:{}),
        media,
        ...(all||section==='summary'?{stats:await stats(ctx)}:{}),
        publicProfile
      };
    },{lock:false});
  }

  async function saveProfile(contractorId,body){
    const value=validateProfile(body);
    return transaction(contractorId,async(ctx)=>{
      await ensure(ctx,value.business_name);

      if(body?.coverMode!==undefined){
        if(!['photo','slider'].includes(body.coverMode)){
          fail(400,'Choose Cover Photo or Cover Slider.');
        }
        await ctx.run(
          'UPDATE contractor_showcase_profiles SET cover_mode=? WHERE contractor_id=?',
          body.coverMode,contractorId
        );
      }

      if(body?.mainVideoId!==undefined){
        const selected=body.mainVideoId;

        if(selected!==null&&selected!==''&&(
          typeof selected!=='string'||
          !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(selected)
        )){
          fail(400,'Invalid main profile video.');
        }

        if(selected){
          const video=await ctx.first(
            'SELECT id,video_url FROM contractor_showcase_videos WHERE contractor_id=? AND id=?',
            contractorId,selected
          );

          if(!video)fail(400,'Choose a video belonging to this contractor.');

          const uploaded=await ctx.first(
            "SELECT id FROM contractor_showcase_media WHERE contractor_id=? AND owner_id=? AND owner_type='video_file' LIMIT 1",
            contractorId,selected
          );

          if(!uploaded&&!video.video_url){
            fail(400,'Upload a video or add a video link first.');
          }
        }

        await ctx.run(
          'UPDATE contractor_showcase_profiles SET main_video_id=? WHERE contractor_id=?',
          selected||null,contractorId
        );
      }
      if(value.mainServiceIds!==undefined){
        value.business_category=await saveMainServices(ctx,value.mainServiceIds);
      }else{
        const current=await ctx.first(
          'SELECT business_category FROM contractor_showcase_profiles WHERE contractor_id=?',contractorId
        );
        value.business_category=current.business_category;
      }
      await ctx.run(
        `UPDATE contractor_showcase_profiles SET business_name=?,business_category=?,
         about=?,phone=?,website_url=?,business_address=?,facebook_url=?,
         instagram_url=?,x_url=?,other_social_links=?,version=version+1
         WHERE contractor_id=?`,
        value.business_name,value.business_category,value.about,value.phone,
        value.website_url,value.business_address,value.facebook_url,
        value.instagram_url,value.x_url,JSON.stringify(value.other_social_links),
        contractorId
      );
      await ensureContractorPublicProfile(ctx.run,contractorId,value.business_name,slugHistoryEnabled);
      return {saved:true};
    });
  }

  function saveNames(table,label){
    return async(contractorId,body)=>{
      const names=validateNames(body,label);
      return transaction(contractorId,async(ctx)=>{
        await ensure(ctx);
        await replaceNames(ctx,table,names);
        // Keep the account's service-area summary (contractor lists) in step.
        if(table==='contractor_showcase_areas'&&names.length){
          await ctx.run('UPDATE users SET area=? WHERE id=?',names.join(', ').slice(0,150),contractorId);
        }
        return {saved:true,names};
      });
    };
  }

  async function saveEntity(contractorId,kind,body,id=null){
    if(body?.addOnly===true&&id!==null)fail(400,'Add-only imports cannot edit an existing project or gallery.');
    const config=entities[kind];
    if(!config)fail(404,'Showcase endpoint unavailable.');
    const value=config.validate(body);
    const importId=id===null&&body?.importId!=null?uuid(body.importId,'import'):null;
    if(kind==='projects'&&body?.tags!==undefined){
      if(!Array.isArray(body.tags)||body.tags.length>25)fail(400,'Enter up to 25 project tags.');
      const names=body.tags.map(tag=>text(tag,'project tag',40,false).replace(/\s+/gu,' '));
      const tags=validateNames({names},'tags');
      if(projectTagsEnabled)value.tags=JSON.stringify(tags);
      else if(tags.length)fail(503,'Project tags require migration 021.');
    }
    if(kind==='projects'&&body?.youtubeUrls!==undefined){
      const ids=projectYoutubeIds(body.youtubeUrls);
      if(projectYoutubeEnabled)value.youtube_ids=JSON.stringify(ids);
      else if(ids.length)fail(503,'Project YouTube links require migration 023.');
    }
    if(kind==='projects'&&body?.driveVideoUrls!==undefined){
      const urls=projectDriveUrls(body.driveVideoUrls);
      if(projectDriveEnabled)value.drive_video_urls=JSON.stringify(urls);
      else if(urls.length)fail(503,'Google Drive links require migration 025.');
    }
    const columns=Object.keys(value);

    return transaction(contractorId,async(ctx)=>{
      await ensure(ctx);

      if(id!==null){
        await owned(ctx,kind,id);
        await ctx.run(
          'UPDATE '+config.table+' SET '+columns.map(column=>column+'=?').join(',')+
          ' WHERE contractor_id=? AND id=?',
          ...columns.map(column=>value[column]),contractorId,id
        );
      }else{
        if(importId){
          const existing=await ctx.first(
            'SELECT id FROM '+config.table+' WHERE contractor_id=? AND id=?',contractorId,importId
          );
          if(existing)return {id:existing.id};
        }
        const group=await ctx.first(
          'SELECT COUNT(*) AS n,COALESCE(MAX(sort_order),-1) AS last FROM '+
          config.table+' WHERE contractor_id=?',contractorId
        );
        if(Number(group.n)>=config.max){
          fail(409,'Maximum '+config.max+' '+config.label+'s.');
        }
        id=importId??randomUUID();
        await ctx.run(
          'INSERT INTO '+config.table+' (id,contractor_id,sort_order,'+columns.join(',')+
          ') VALUES (?,?,?,'+columns.map(()=>'?').join(',')+')',
          id,contractorId,Number(group.last)+1,...columns.map(column=>value[column])
        );
      }
      if(kind==='projects'&&listCategoriesEnabled&&projectTagsEnabled)await syncProjectServices(ctx.run,contractorId);
      return {id};
    });
  }

  async function removeMediaRows(ctx,rows){
    if(!rows.length)return;
    for(const row of rows){
      await ctx.run(
        'DELETE FROM contractor_showcase_media WHERE contractor_id=? AND id=?',
        ctx.contractorId,row.id
      );
      ctx.cleanup.push(row.storage_key);
    }
  }

  async function deleteEntity(contractorId,kind,id){
    const config=entities[kind];
    if(!config)fail(404,'Showcase endpoint unavailable.');
    return transaction(contractorId,async(ctx)=>{
      await owned(ctx,kind,id);
      if(kind==='videos'){
        await ctx.run(
          'UPDATE contractor_showcase_profiles SET main_video_id=NULL WHERE contractor_id=? AND main_video_id=?',
          contractorId,id
        );
      }
      if(config.media.length){
        const rows=await ctx.run(
          'SELECT id,storage_key FROM contractor_showcase_media WHERE contractor_id=? AND owner_id=? AND owner_type IN ('+
          config.media.map(()=>'?').join(',')+')',
          contractorId,id,...config.media
        );
        await removeMediaRows(ctx,rows);
      }
      await ctx.run(
        'DELETE FROM '+config.table+' WHERE contractor_id=? AND id=?',contractorId,id
      );
      return {deleted:true};
    });
  }

  async function uploadMedia(contractorId,body){
    const ownerType=body?.ownerType;
    const rule=Object.hasOwn(ownerTypes,ownerType??'')?ownerTypes[ownerType]:null;
    if(!rule)fail(400,'Invalid media field.');
    const ownerId=rule.entity?uuid(body?.ownerId,'media owner'):null;
    const requestId=body?.uploadId==null?null:uuid(body.uploadId,'upload');
    const replacementId=body?.replacementId==null?null:uuid(body.replacementId,'replacement file');
    if(body?.addOnly===true&&(replacementId||rule.single))fail(400,'Add-only imports cannot replace media.');
    const file=rule.kind==='video'?decodeVideo(body?.data):decodeImage(body?.data);
    const photoTitle=projectPhotoTitlesEnabled&&ownerType==='project_image'&&body?.photoTitle!==undefined
      ?text(body.photoTitle,'photo title',160,false):null;

    return transaction(contractorId,async(ctx)=>{
      await ensure(ctx);
      if(rule.entity)await owned(ctx,rule.entity,ownerId);
      if(requestId){
        const prior=await ctx.first(
          'SELECT id FROM contractor_showcase_media WHERE contractor_id=? AND id=? AND owner_type=? AND owner_id <=> ?',
          contractorId,requestId,ownerType,ownerId
        );
        if(prior)return {id:prior.id};
      }
      if(replacementId){
        const replacement=await ctx.first(
          'SELECT id,storage_key FROM contractor_showcase_media WHERE contractor_id=? AND id=? AND owner_type=? AND owner_id <=> ?',
          contractorId,replacementId,ownerType,ownerId
        );
        if(replacement)await removeMediaRows(ctx,[replacement]);
      }

      const total=await ctx.first(
        'SELECT COUNT(*) AS n,COALESCE(SUM(size_bytes),0) AS bytes FROM contractor_showcase_media WHERE contractor_id=?',
        contractorId
      );
      if(Number(total.n)>=maxContractorFiles||
         Number(total.bytes)+file.bytes.length>maxContractorBytes){
        fail(409,'Showcase storage limit reached for this contractor.');
      }

      const existing=await ctx.run(
        `SELECT id,storage_key,sort_order FROM contractor_showcase_media
         WHERE contractor_id=? AND owner_type=? AND owner_id <=> ?
         ORDER BY sort_order`,
        contractorId,ownerType,ownerId
      );
      if(rule.single){
        await removeMediaRows(ctx,existing);
      }else if(existing.length>=maxGroupFiles){
        fail(409,'Maximum '+maxGroupFiles+' files per gallery.');
      }

      const id=requestId??randomUUID();
      const key=randomUUID()+'.'+file.extension;
      await fs.mkdir(directory,{recursive:true,mode:0o700});
      await fs.writeFile(filename(key),file.bytes,{flag:'wx',mode:0o600});
      try{
        await ctx.run(
          `INSERT INTO contractor_showcase_media
           (id,contractor_id,owner_type,owner_id,media_type,storage_key,
            mime_type,size_bytes,sort_order${photoTitle!==null?',photo_title':''})
           VALUES (?,?,?,?,?,?,?,?,?${photoTitle!==null?',?':''})`,
          id,contractorId,ownerType,ownerId,rule.kind,key,file.mimeType,
          file.bytes.length,
          rule.single||!existing.length?0:Math.max(...existing.map(row=>row.sort_order))+1,
          ...(photoTitle!==null?[photoTitle]:[])
        );
      }catch(error){
        await fs.unlink(filename(key)).catch(()=>{});
        throw error;
      }
      return {id,mimeType:file.mimeType,sizeBytes:file.bytes.length};
    });
  }

  async function uploadPart(contractorId,body){
    const uploadId=uuid(body?.uploadId,'upload');
    const {index,count,data}=body;
    if(!Number.isInteger(index)||!Number.isInteger(count)||count<1||count>maxChunks||
       index<0||index>=count||typeof data!=='string'||!data.length||data.length>chunkLength||
       (index<count-1&&data.length!==chunkLength)||!/^[A-Za-z0-9+/]+={0,2}$/.test(data)){
      fail(400,'Invalid upload part. Select the file again.');
    }
    await transaction(contractorId,async()=>{
      await fs.mkdir(uploadDirectory,{recursive:true,mode:0o700});
      await fs.writeFile(path.join(uploadDirectory,contractorId+'-'+uploadId+'-'+index),data,{mode:0o600});
    });
    await cleanOldUploadParts();
    if(index<count-1)return {received:true};

    const files=Array.from({length:count},(_,part)=>path.join(uploadDirectory,contractorId+'-'+uploadId+'-'+part));
    let content;
    try{content=(await Promise.all(files.map(file=>fs.readFile(file,'utf8')))).join('');}
    catch(error){
      if(error.code==='ENOENT')fail(409,'An upload part is missing. Save again to retry the file.');
      throw error;
    }
    const payload={...body,data:content};
    const result=body.ownerType==='logo'?await saveLogo(contractorId,payload):await uploadMedia(contractorId,payload);
    await Promise.all(files.map(file=>fs.unlink(file).catch(()=>{})));
    return result;
  }

  async function readMedia(contractorId,id){
    uuid(id,'media');
    const row=await transaction(contractorId,ctx=>ctx.first(
      'SELECT storage_key,mime_type,size_bytes FROM contractor_showcase_media WHERE contractor_id=? AND id=?',
      contractorId,id
    ));
    if(!row)fail(404,'Media unavailable.');
    let bytes;
    try{bytes=await fs.readFile(filename(row.storage_key));}
    catch(error){if(error.code==='ENOENT')fail(404,'Media unavailable.');throw error;}
    if(bytes.length!==Number(row.size_bytes))fail(409,'Invalid stored media.');
    return {mimeType:row.mime_type,data:bytes.toString('base64')};
  }

  async function deleteMedia(contractorId,id){
    uuid(id,'media');
    return transaction(contractorId,async(ctx)=>{
      const row=await ctx.first(
        'SELECT id,storage_key FROM contractor_showcase_media WHERE contractor_id=? AND id=?',
        contractorId,id
      );
      if(!row)return {deleted:true};
      await removeMediaRows(ctx,[row]);
      return {deleted:true};
    });
  }

  async function reorder(contractorId,body){
    const ids=body?.ids;
    if(!Array.isArray(ids)||ids.length>2000||new Set(ids).size!==ids.length){
      fail(400,'Invalid order.');
    }
    ids.forEach(id=>uuid(id));
    const kind=body?.kind;
    let titles=null;
    if(body?.photoTitles!==undefined){
      if(!projectPhotoTitlesEnabled)fail(503,'Photo titles require migration 022.');
      if(kind!=='media'||!['project_cover','project_image'].includes(body.ownerType)||
        !Array.isArray(body.photoTitles)||body.photoTitles.length!==ids.length||ids.length>maxGroupFiles){
        fail(400,'Invalid project photo titles.');
      }
      titles=body.photoTitles.map(title=>text(title,'photo title',160,false));
    }

    let table;let where='contractor_id=?';let args=[contractorId];
    if(kind==='media'){
      const rule=Object.hasOwn(ownerTypes,body?.ownerType??'')?ownerTypes[body.ownerType]:null;
      if(!rule||(rule.single&&(!titles||ids.length!==1)))fail(400,'Invalid media field.');
      table='contractor_showcase_media';
      where+=' AND owner_type=? AND owner_id <=> ?';
      args.push(body.ownerType,rule.entity?uuid(body?.ownerId,'media owner'):null);
    }else if(Object.hasOwn(entities,kind??'')){
      table=entities[kind].table;
    }else{
      fail(400,'Invalid order.');
    }

    return transaction(contractorId,async(ctx)=>{
      const rows=await ctx.run('SELECT id FROM '+table+' WHERE '+where,...args);
      const current=new Set(rows.map(row=>row.id));
      if(current.size!==ids.length||ids.some(id=>!current.has(id))){
        fail(409,'The list changed. Reload and try again.');
      }
      for(const [index,id] of ids.entries()){
        await ctx.run(
          'UPDATE '+table+' SET sort_order=?'+(titles?',photo_title=?':'')+' WHERE '+where+' AND id=?',
          index,...(titles?[titles[index]]:[]),...args,id
        );
      }
      return {saved:true};
    });
  }

  async function readLogo(contractorId){
    const row=await transaction(contractorId,ctx=>ctx.first(
      "SELECT data FROM account_images WHERE user_id=? AND kind='profile'",contractorId
    ));
    if(!row)fail(404,'No business logo yet.');
    return {mimeType:logoMime(row.data),data:row.data};
  }

  async function saveLogo(contractorId,body){
    const data=validateLogo(body?.data);
    if(!data)fail(400,'Choose a logo image.');
    return transaction(contractorId,async(ctx)=>{
      await ctx.run(
        "INSERT INTO account_images (user_id,kind,data) VALUES (?,'profile',?) ON DUPLICATE KEY UPDATE "+
          (body.keepExistingLogo===true||body.addOnly===true?'data=data':'data=?'),
        contractorId,data,...(body.keepExistingLogo===true||body.addOnly===true?[]:[data])
      );
      return {saved:true};
    });
  }

  async function savePublication(contractorId,body){
    for(const key of ['published','showPhone','showAddress']){
      if(typeof body?.[key]!=='boolean')fail(400,'Invalid visibility setting.');
    }
    if(body.published&&body.confirmPublication!==true){
      fail(400,'Confirm authorization to publish this business.');
    }
    return transaction(contractorId,async(ctx)=>{
      await ensure(ctx);
      if(body.published){
        const logo=await ctx.first(
          "SELECT 1 AS present FROM account_images WHERE user_id=? AND kind='profile'",contractorId
        );
        if(!logo)fail(409,'Add the business logo before publishing.');
      }
      const profile=await ctx.first(
        'SELECT business_name FROM contractor_showcase_profiles WHERE contractor_id=?',contractorId
      );
      await ensureContractorPublicProfile(ctx.run,contractorId,profile.business_name,slugHistoryEnabled);
      await ctx.run(
        `UPDATE contractor_public_profiles
         SET published=?,show_phone=?,show_address=?,version=version+1
         WHERE contractor_id=?`,
        Number(body.published),Number(body.showPhone),Number(body.showAddress),contractorId
      );
      return {saved:true};
    });
  }

  // ---------- public website (published profiles only) ----------

  const query=async(sql,...args)=>(await db.execute(sql,args))[0];
  const unavailable=()=>fail(404,'Profile unavailable.');

  async function publicDirectory(){
    if(!enabled)return {professionals:[],projects:[]};
    const published=`FROM contractor_public_profiles p
      JOIN users u ON u.id=p.contractor_id
      JOIN contractor_showcase_profiles s ON s.contractor_id=p.contractor_id`;
    const visible='p.published=1 AND u.contractor=1 AND u.blocked=0';
    const [profiles,services,areas,projects]=await Promise.all([
      query(`SELECT p.slug,s.business_name AS name,s.business_category AS category,s.about AS description,
        (SELECT m.id FROM contractor_showcase_media m WHERE m.contractor_id=u.id AND m.owner_type='cover_photo'
          ORDER BY m.sort_order,m.created_at,m.id LIMIT 1) AS cover
        ${reviewsEnabled?`, (SELECT AVG(r.rating) FROM contractor_profile_reviews r
          WHERE r.contractor_id=u.id AND r.published=1) AS rating,
          (SELECT COUNT(*) FROM contractor_profile_reviews r
          WHERE r.contractor_id=u.id AND r.published=1) AS reviewCount`:''},
        EXISTS(SELECT 1 FROM account_images i WHERE i.user_id=u.id AND i.kind='profile') AS hasLogo
        ${published} WHERE ${visible} ORDER BY s.business_name,p.slug`),
      query(`SELECT p.slug,service.id FROM services service
        JOIN users u ON (LOWER(u.service)=LOWER(service.title) OR EXISTS (
          SELECT 1 FROM contractor_services cs WHERE cs.user_id=u.id AND cs.service_id=service.id
        ))
        JOIN contractor_public_profiles p ON p.contractor_id=u.id
        JOIN contractor_showcase_profiles s ON s.contractor_id=u.id
        WHERE ${visible} AND service.active=1 ORDER BY service.title`),
      query(`SELECT p.slug,a.name ${published}
        JOIN contractor_showcase_areas a ON a.contractor_id=u.id
        WHERE ${visible} ORDER BY a.sort_order,a.created_at`),
      query(`SELECT p.slug,j.id,j.name${projectTagsEnabled?',j.tags':''},
        (SELECT m.id FROM contractor_showcase_media m WHERE m.contractor_id=u.id
         AND m.owner_id=j.id AND m.owner_type IN ('project_cover','project_image')
         ORDER BY (m.owner_type='project_cover') DESC,m.sort_order,m.created_at,m.id LIMIT 1) AS image
        ${published} JOIN contractor_showcase_projects j ON j.contractor_id=u.id
        WHERE ${visible} ORDER BY j.sort_order,j.created_at DESC,j.id`)
    ]);
    const professionals=new Map(profiles.map(({slug,name,category,description,hasLogo,cover,rating,reviewCount})=>[
      slug,{slug,name,category,...(description?{description:String(description).slice(0,500)}:{}),hasLogo:Boolean(hasLogo),serviceIds:[],areas:[],
        ...(cover?{cover}:{}),...(rating!=null?{rating:Number(rating)}:{}),
        ...(reviewCount!=null?{reviewCount:Number(reviewCount)}:{})}
    ]));
    for(const {slug,id} of services)professionals.get(slug)?.serviceIds.push(id);
    for(const {slug,name} of areas)professionals.get(slug)?.areas.push(name);
    return {
      professionals:[...professionals.values()],
      projects:projects.filter(project=>project.image&&professionals.has(project.slug))
        .map(project=>({...project,tags:parseJson(project.tags)??[]}))
    };
  }

  const slugOwner=slugHistoryEnabled
    ? 'p.contractor_id=(SELECT contractor_id FROM contractor_profile_slugs WHERE slug=?)'
    : 'p.slug=?';

  async function publicProfile(slug){
    if(!enabled||!validContractorSlug(slug))unavailable();
    const [row]=await query(
      `SELECT s.*,p.slug,p.show_phone,p.show_address,u.service
       FROM contractor_public_profiles p
       JOIN users u ON u.id=p.contractor_id
       JOIN contractor_showcase_profiles s ON s.contractor_id=p.contractor_id
       WHERE ${slugOwner} AND p.published=1 AND u.contractor=1 AND u.blocked=0`,
      slug
    );
    if(!row)unavailable();
    const id=row.contractor_id;
    const ctx={
      run:query,first:async(sql,...args)=>(await query(sql,...args))[0],
      user:{service:row.service},contractorId:id
    };
    const lists=await loadEntities(query,id);
    const names=async(table)=>(await query(
      'SELECT name FROM '+table+' WHERE contractor_id=? ORDER BY sort_order,created_at',id
    )).map(item=>item.name);
    const media=await query(
      `SELECT id,owner_type AS ownerType,owner_id AS ownerId${projectPhotoTitlesEnabled?',photo_title AS photoTitle':''}
       FROM contractor_showcase_media WHERE contractor_id=?
       ORDER BY sort_order,created_at,id`,id
    );
    const files=(type,ownerId=null)=>media
      .filter(item=>item.ownerType===type&&(item.ownerId??null)===ownerId)
      .map(item=>item.id);
    const one=(type,ownerId)=>files(type,ownerId)[0]??null;
    const logo=await ctx.first(
      "SELECT data FROM account_images WHERE user_id=? AND kind='profile'",id
    );
    const {options,selected}=await mainServices(ctx);
    const safe=value=>{try{return link(value,'link');}catch{return '';}};

    return {
      slug:row.slug,
      businessName:row.business_name,
      businessCategory:row.business_category??'',
      mainServices:selected.map(serviceId=>options.find(item=>item.id===serviceId)?.title).filter(Boolean),
      serviceIds:selected,
      about:row.about,
      phone:row.show_phone?row.phone:'',
      address:row.show_address?row.business_address:'',
      website:safe(row.website_url),
      mainVideoId:row.main_video_id??null,
      socialLinks:[
        ['Facebook',row.facebook_url],['Instagram',row.instagram_url],['X',row.x_url],
        ...(parseJson(row.other_social_links)??[]).map(item=>[item.label||'Link',item.url])
      ].map(([label,url])=>({label,url:safe(url)})).filter(item=>item.url),
      logo:logo?.data??null,
      coverMode:row.cover_mode==='photo'?'photo':'slider',
      coverImages:row.cover_mode==='photo'
        ?files('cover_photo').slice(0,1)
        :files('cover_photo'),
      listCategories:await listCategories(query,id),
      projects:lists.projects.map(project=>({
        id:project.id,name:project.name,
        tags:project.tags,
        cover:one('project_cover',project.id),
        images:files('project_image',project.id),
        photoTitles:Object.fromEntries(media.filter(item=>item.ownerId===project.id&&
          ['project_cover','project_image'].includes(item.ownerType)&&item.photoTitle)
          .map(item=>[item.id,item.photoTitle])),
        videos:files('project_video',project.id),
        ...(projectYoutubeEnabled?{youtubeIds:project.youtubeIds}:{}),
        ...(projectDriveEnabled?{driveVideoUrls:project.driveVideoUrls}:{})
      })),
      videos:lists.videos.map(video=>({
        id:video.id,title:video.title,url:safe(video.videoUrl),
        file:one('video_file',video.id),thumbnail:one('video_thumbnail',video.id)
      })),
      services:await names('contractor_showcase_services'),
      areas:await names('contractor_showcase_areas'),
      awards:(lists.awards??[]).map(item=>({
        id:item.id,name:item.name,image:one('award_image',item.id)
      })),
      credentials:lists.credentials.map(item=>({
        name:item.name,badge:one('credential_badge',item.id)
      })),
      reviews:await profileReviews(query,id,true),
      ideabooks:lists.ideabooks.map(book=>{
        const images=files('ideabook_image',book.id);
        return {id:book.id,name:book.name,cover:one('ideabook_cover',book.id),images,imageCount:images.length};
      }),
      stats:await stats(ctx)
    };
  }

  async function publicMedia(slug,id){
    if(!enabled||!validContractorSlug(slug)||!/^[a-f0-9-]{36}$/.test(id??''))unavailable();
    const [row]=await query(
      `SELECT m.storage_key,m.mime_type,m.size_bytes
       FROM contractor_showcase_media m
       JOIN contractor_public_profiles p ON p.contractor_id=m.contractor_id
       JOIN users u ON u.id=p.contractor_id
       WHERE ${slugOwner} AND m.id=? AND p.published=1
       AND u.contractor=1 AND u.blocked=0
       AND m.owner_type IN (`+Object.keys(ownerTypes).map(()=>'?').join(',')+`)`,
      slug,id,...Object.keys(ownerTypes)
    );
    if(!row)fail(404,'Media unavailable.');
    let bytes;
    try{bytes=await fs.readFile(filename(row.storage_key));}
    catch(error){if(error.code==='ENOENT')fail(404,'Media unavailable.');throw error;}
    if(bytes.length!==Number(row.size_bytes))fail(404,'Media unavailable.');
    return {mimeType:row.mime_type,bytes};
  }

  return {
    get,saveProfile,saveSlug,savePublication,publicProfile,publicMedia,publicDirectory,saveListCategory,deleteListCategory,
    saveServices:saveNames('contractor_showcase_services','services'),
    saveAreas:saveNames('contractor_showcase_areas','areas'),
    saveEntity,deleteEntity,saveReview,deleteReview,
    uploadMedia,uploadPart,readMedia,deleteMedia,reorder,
    readLogo,saveLogo
  };
}
