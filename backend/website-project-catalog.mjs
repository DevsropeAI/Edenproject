// Website projects (migration 012): categories (two levels), projects and
// project photos with a title and description. Managed from the admin
// "Website projects" section; published projects are read by the website.
// Photo and category image files are stored outside the database.
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {randomUUID} from 'node:crypto';

const fail=(status,message)=>{
  throw Object.assign(Error(message),{status});
};

export const maxPhotoBytes=5*1024*1024;
const maxPhotosPerProject=60;
export const categoryIcons=['grid','house','kitchen','bath','sofa','bed','plant','tools','door','brief'];

const directory=path.resolve(
  process.env.QC_PROJECT_MEDIA_DIR||
  path.join(os.homedir(),'QualityCopilot-private-media','website-projects')
);

function filename(key){
  if(!/^[a-f0-9-]{36}\.(jpg|png|webp)$/.test(key??''))fail(404,'Image unavailable.');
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

export function uuid(value,label='identifier'){
  if(typeof value!=='string'||
    !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(value)){
    fail(400,'Invalid '+label+'.');
  }
  return value;
}

export function slugify(value,attempt=1){
  let base=value.normalize('NFKD').replace(/[̀-ͯ]/g,'').toLowerCase()
    .replace(/&/g,' and ').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
  if(!base)base='item';
  const suffix=attempt===1?'':'-'+attempt;
  return base.slice(0,150-suffix.length).replace(/-+$/g,'')+suffix;
}

/** JPEG, PNG or WebP up to 5 MB, sent as base64. */
export function decodePhoto(value){
  if(typeof value!=='string'||!value||value.length>Math.ceil(maxPhotoBytes/3)*4){
    fail(400,'Choose a JPEG, PNG or WebP image up to 5 MB.');
  }
  const bytes=Buffer.from(value,'base64');
  if(!bytes.length||bytes.length>maxPhotoBytes||bytes.toString('base64')!==value){
    fail(400,'Invalid image.');
  }
  if(bytes.subarray(0,3).equals(Buffer.from([255,216,255])))return {bytes,extension:'jpg',mimeType:'image/jpeg'};
  if(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return {bytes,extension:'png',mimeType:'image/png'};
  if(bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP'){
    return {bytes,extension:'webp',mimeType:'image/webp'};
  }
  fail(400,'Choose a JPEG, PNG or WebP image up to 5 MB.');
}

export function validateCategory(body){
  const icon=body?.icon??'grid';
  if(!categoryIcons.includes(icon))fail(400,'Choose a valid icon.');
  const parentId=body?.parentId===null||body?.parentId===undefined||body?.parentId===''
    ?null:uuid(body.parentId,'main category');
  return {name:text(body?.name,'category name',80),icon,parentId};
}

export function validateProject(body){
  if(body?.published!==undefined&&typeof body.published!=='boolean')fail(400,'Invalid published value.');
  return {
    title:text(body?.title,'project title',160),
    categoryId:uuid(body?.categoryId,'category'),
    description:text(body?.description,'project description',5000,false),
    published:body?.published===true
  };
}

export function validatePhotoDetails(body){
  return {
    title:text(body?.title,'image title',160,false),
    description:text(body?.description,'image description',2000,false)
  };
}

function validateOrder(body,label){
  const ids=body?.ids;
  if(!Array.isArray(ids)||!ids.length||ids.length>500||new Set(ids).size!==ids.length){
    fail(400,'Invalid '+label+' order.');
  }
  return ids.map(id=>uuid(id,label));
}

// ---------- service ----------

export function createWebsiteProjects({db,enabled}){
  const off=()=>fail(503,'Website projects are not available. Apply migration 012.');

  async function transaction(work){
    if(!enabled)off();
    const c=await db.getConnection();
    const cleanup=[];
    try{
      await c.beginTransaction();
      const run=async(sql,...args)=>(await c.execute(sql,args))[0];
      const result=await work({run,first:async(sql,...args)=>(await run(sql,...args))[0],cleanup});
      await c.commit();
      for(const key of cleanup)await fs.unlink(filename(key)).catch(()=>{});
      return result;
    }catch(error){
      await c.rollback().catch(()=>{});
      throw error;
    }finally{
      c.release();
    }
  }

  const query=async(sql,...args)=>{
    if(!enabled)off();
    return (await db.execute(sql,args))[0];
  };

  async function writeFile(file){
    const id=randomUUID();
    const key=id+'.'+file.extension;
    await fs.mkdir(directory,{recursive:true,mode:0o700});
    await fs.writeFile(filename(key),file.bytes,{flag:'wx',mode:0o600});
    return {id,key};
  }

  async function uniqueSlug(ctx,table,name,ownId){
    for(let attempt=1;attempt<=500;attempt++){
      const slug=slugify(name,attempt);
      const taken=await ctx.first('SELECT id FROM '+table+' WHERE slug=?',slug);
      if(!taken||taken.id===ownId)return slug;
    }
    fail(409,'Could not create a unique web address for this name.');
  }

  const categoryRow=row=>({
    id:row.id,parentId:row.parent_id,slug:row.slug,name:row.name,icon:row.icon,
    hasImage:Boolean(row.image_key),sortOrder:row.sort_order
  });

  async function categories(run){
    return (await run(
      `SELECT c.*,(SELECT COUNT(*) FROM website_projects p WHERE p.category_id=c.id) AS project_count
       FROM website_project_categories c
       ORDER BY c.parent_id IS NOT NULL,c.sort_order,c.name`
    )).map(row=>({...categoryRow(row),projectCount:Number(row.project_count)}));
  }

  // ----- admin: overview -----

  async function overview(){
    const projects=await query(
      `SELECT p.id,p.slug,p.title,p.category_id,p.published,p.sort_order,p.updated_at,
        (SELECT COUNT(*) FROM website_project_photos f WHERE f.project_id=p.id) AS photo_count,
        (SELECT f.id FROM website_project_photos f WHERE f.project_id=p.id ORDER BY f.sort_order,f.created_at LIMIT 1) AS cover_id
       FROM website_projects p ORDER BY p.sort_order,p.created_at`
    );
    return {
      icons:categoryIcons,
      categories:await categories(query),
      projects:projects.map(row=>({
        id:row.id,slug:row.slug,title:row.title,categoryId:row.category_id,
        published:Boolean(row.published),photoCount:Number(row.photo_count),
        coverId:row.cover_id,updatedAt:row.updated_at
      }))
    };
  }

  // ----- admin: categories -----

  async function checkParent(ctx,parentId,ownId){
    if(!parentId)return;
    if(parentId===ownId)fail(400,'A category cannot be inside itself.');
    const parent=await ctx.first('SELECT id,parent_id FROM website_project_categories WHERE id=?',parentId);
    if(!parent)fail(400,'Main category unavailable.');
    if(parent.parent_id)fail(400,'Subcategories can only be placed under a main category.');
    if(ownId){
      const child=await ctx.first('SELECT id FROM website_project_categories WHERE parent_id=? LIMIT 1',ownId);
      if(child)fail(409,'This category has subcategories, so it must stay a main category.');
    }
  }

  async function saveCategoryImage(ctx,id,data,current){
    if(data===undefined)return;
    if(data===null){
      if(current?.image_key)ctx.cleanup.push(current.image_key);
      await ctx.run('UPDATE website_project_categories SET image_key=NULL,image_mime=NULL,image_size=NULL WHERE id=?',id);
      return;
    }
    const file=decodePhoto(data);
    const {key}=await writeFile(file);
    try{
      await ctx.run('UPDATE website_project_categories SET image_key=?,image_mime=?,image_size=? WHERE id=?',
        key,file.mimeType,file.bytes.length,id);
    }catch(error){
      await fs.unlink(filename(key)).catch(()=>{});
      throw error;
    }
    if(current?.image_key)ctx.cleanup.push(current.image_key);
  }

  async function createCategory(body){
    const value=validateCategory(body);
    return transaction(async(ctx)=>{
      await checkParent(ctx,value.parentId,null);
      const id=randomUUID();
      const order=await ctx.first(
        'SELECT COALESCE(MAX(sort_order)+1,0) AS n FROM website_project_categories WHERE parent_id <=> ?',value.parentId
      );
      await ctx.run(
        'INSERT INTO website_project_categories (id,parent_id,slug,name,icon,sort_order) VALUES (?,?,?,?,?,?)',
        id,value.parentId,await uniqueSlug(ctx,'website_project_categories',value.name,null),
        value.name,value.icon,Number(order.n)
      );
      await saveCategoryImage(ctx,id,body?.image,null);
      return {id};
    });
  }

  async function updateCategory(id,body){
    uuid(id,'category');
    const value=validateCategory(body);
    return transaction(async(ctx)=>{
      const current=await ctx.first('SELECT * FROM website_project_categories WHERE id=? FOR UPDATE',id);
      if(!current)fail(404,'Category unavailable.');
      await checkParent(ctx,value.parentId,id);
      const slug=current.name===value.name?current.slug
        :await uniqueSlug(ctx,'website_project_categories',value.name,id);
      await ctx.run(
        'UPDATE website_project_categories SET parent_id=?,slug=?,name=?,icon=? WHERE id=?',
        value.parentId,slug,value.name,value.icon,id
      );
      await saveCategoryImage(ctx,id,body?.image,current);
      return {saved:true};
    });
  }

  async function deleteCategory(id){
    uuid(id,'category');
    return transaction(async(ctx)=>{
      const current=await ctx.first('SELECT * FROM website_project_categories WHERE id=? FOR UPDATE',id);
      if(!current)fail(404,'Category unavailable.');
      if(await ctx.first('SELECT id FROM website_project_categories WHERE parent_id=? LIMIT 1',id)){
        fail(409,'Move or delete its subcategories first.');
      }
      if(await ctx.first('SELECT id FROM website_projects WHERE category_id=? LIMIT 1',id)){
        fail(409,'Move the projects in this category to another category first.');
      }
      await ctx.run('DELETE FROM website_project_categories WHERE id=?',id);
      if(current.image_key)ctx.cleanup.push(current.image_key);
      return {deleted:true};
    });
  }

  async function reorderCategories(body){
    const ids=validateOrder(body,'category');
    return transaction(async(ctx)=>{
      const rows=await ctx.run(
        'SELECT id,parent_id FROM website_project_categories WHERE id IN ('+ids.map(()=>'?').join(',')+')',...ids
      );
      if(rows.length!==ids.length||new Set(rows.map(row=>row.parent_id??'')).size!==1){
        fail(400,'Reorder categories within the same group.');
      }
      for(const [index,id] of ids.entries()){
        await ctx.run('UPDATE website_project_categories SET sort_order=? WHERE id=?',index,id);
      }
      return {saved:true};
    });
  }

  // ----- admin: projects -----

  async function project(id){
    uuid(id,'project');
    const [row]=await query('SELECT * FROM website_projects WHERE id=?',id);
    if(!row)fail(404,'Project unavailable.');
    const photos=await query(
      'SELECT id,title,description,mime_type,size_bytes FROM website_project_photos WHERE project_id=? ORDER BY sort_order,created_at',id
    );
    return {
      id:row.id,slug:row.slug,title:row.title,categoryId:row.category_id,
      description:row.description,published:Boolean(row.published),
      photos:photos.map(photo=>({id:photo.id,title:photo.title,description:photo.description,
        mimeType:photo.mime_type,sizeBytes:photo.size_bytes}))
    };
  }

  async function categoryExists(ctx,id){
    if(!await ctx.first('SELECT id FROM website_project_categories WHERE id=?',id))fail(400,'Choose a category.');
  }

  async function createProject(body){
    // New projects are published by default; the website shows a project
    // once it has at least one image.
    const value=validateProject({published:true,...body});
    return transaction(async(ctx)=>{
      await categoryExists(ctx,value.categoryId);
      const id=randomUUID();
      const order=await ctx.first('SELECT COALESCE(MAX(sort_order)+1,0) AS n FROM website_projects');
      await ctx.run(
        `INSERT INTO website_projects (id,slug,title,category_id,description,published,sort_order)
         VALUES (?,?,?,?,?,?,?)`,
        id,await uniqueSlug(ctx,'website_projects',value.title,null),value.title,value.categoryId,
        value.description,value.published?1:0,Number(order.n)
      );
      return {id};
    });
  }

  async function updateProject(id,body){
    uuid(id,'project');
    const value=validateProject(body);
    return transaction(async(ctx)=>{
      const current=await ctx.first('SELECT * FROM website_projects WHERE id=? FOR UPDATE',id);
      if(!current)fail(404,'Project unavailable.');
      await categoryExists(ctx,value.categoryId);
      const slug=current.title===value.title?current.slug:await uniqueSlug(ctx,'website_projects',value.title,id);
      await ctx.run(
        'UPDATE website_projects SET slug=?,title=?,category_id=?,description=?,published=? WHERE id=?',
        slug,value.title,value.categoryId,value.description,value.published?1:0,id
      );
      return {saved:true,slug};
    });
  }

  async function deleteProject(id){
    uuid(id,'project');
    return transaction(async(ctx)=>{
      const photos=await ctx.run('SELECT storage_key FROM website_project_photos WHERE project_id=?',id);
      const result=await ctx.run('DELETE FROM website_projects WHERE id=?',id);
      if(!result.affectedRows)fail(404,'Project unavailable.');
      ctx.cleanup.push(...photos.map(photo=>photo.storage_key));
      return {deleted:true};
    });
  }

  async function reorderProjects(body){
    const ids=validateOrder(body,'project');
    return transaction(async(ctx)=>{
      const rows=await ctx.run('SELECT id FROM website_projects WHERE id IN ('+ids.map(()=>'?').join(',')+')',...ids);
      if(rows.length!==ids.length)fail(400,'Invalid project order.');
      for(const [index,id] of ids.entries())await ctx.run('UPDATE website_projects SET sort_order=? WHERE id=?',index,id);
      return {saved:true};
    });
  }

  // ----- admin: photos -----

  async function addPhoto(projectId,body){
    uuid(projectId,'project');
    const details=validatePhotoDetails(body);
    const file=decodePhoto(body?.data);
    return transaction(async(ctx)=>{
      if(!await ctx.first('SELECT id FROM website_projects WHERE id=? FOR UPDATE',projectId))fail(404,'Project unavailable.');
      const count=await ctx.first(
        'SELECT COUNT(*) AS n,COALESCE(MAX(sort_order)+1,0) AS next FROM website_project_photos WHERE project_id=?',projectId
      );
      if(Number(count.n)>=maxPhotosPerProject)fail(409,'A project can have up to '+maxPhotosPerProject+' images.');
      const {id,key}=await writeFile(file);
      try{
        await ctx.run(
          `INSERT INTO website_project_photos (id,project_id,title,description,storage_key,mime_type,size_bytes,sort_order)
           VALUES (?,?,?,?,?,?,?,?)`,
          id,projectId,details.title,details.description,key,file.mimeType,file.bytes.length,Number(count.next)
        );
      }catch(error){
        await fs.unlink(filename(key)).catch(()=>{});
        throw error;
      }
      return {id};
    });
  }

  async function updatePhoto(projectId,photoId,body){
    uuid(projectId,'project');
    uuid(photoId,'image');
    const details=validatePhotoDetails(body);
    return transaction(async(ctx)=>{
      const result=await ctx.run(
        'UPDATE website_project_photos SET title=?,description=? WHERE id=? AND project_id=?',
        details.title,details.description,photoId,projectId
      );
      if(!result.affectedRows)fail(404,'Image unavailable.');
      return {saved:true};
    });
  }

  async function deletePhoto(projectId,photoId){
    uuid(projectId,'project');
    uuid(photoId,'image');
    return transaction(async(ctx)=>{
      const photo=await ctx.first(
        'SELECT storage_key FROM website_project_photos WHERE id=? AND project_id=? FOR UPDATE',photoId,projectId
      );
      if(!photo)fail(404,'Image unavailable.');
      await ctx.run('DELETE FROM website_project_photos WHERE id=?',photoId);
      ctx.cleanup.push(photo.storage_key);
      return {deleted:true};
    });
  }

  async function reorderPhotos(projectId,body){
    uuid(projectId,'project');
    const ids=validateOrder(body,'image');
    return transaction(async(ctx)=>{
      const rows=await ctx.run(
        'SELECT id FROM website_project_photos WHERE project_id=? AND id IN ('+ids.map(()=>'?').join(',')+')',
        projectId,...ids
      );
      const total=await ctx.first('SELECT COUNT(*) AS n FROM website_project_photos WHERE project_id=?',projectId);
      if(rows.length!==ids.length||Number(total.n)!==ids.length)fail(400,'Invalid image order.');
      for(const [index,id] of ids.entries())await ctx.run('UPDATE website_project_photos SET sort_order=? WHERE id=?',index,id);
      return {saved:true};
    });
  }

  // ----- files -----

  async function readFileRow(row){
    if(!row)fail(404,'Image unavailable.');
    let bytes;
    try{bytes=await fs.readFile(filename(row.key));}
    catch(error){if(error.code==='ENOENT')fail(404,'Image unavailable.');throw error;}
    if(bytes.length!==Number(row.size))fail(404,'Image unavailable.');
    return {mimeType:row.mime,bytes};
  }

  async function photoFile(photoId,{publicOnly}){
    uuid(photoId,'image');
    const [row]=await query(
      `SELECT f.storage_key AS \`key\`,f.mime_type AS mime,f.size_bytes AS size
       FROM website_project_photos f JOIN website_projects p ON p.id=f.project_id
       WHERE f.id=?`+(publicOnly?' AND p.published=1':''),photoId
    );
    return readFileRow(row);
  }

  async function categoryImage(categoryId){
    uuid(categoryId,'category');
    const [row]=await query(
      'SELECT image_key AS `key`,image_mime AS mime,image_size AS size FROM website_project_categories WHERE id=? AND image_key IS NOT NULL',
      categoryId
    );
    return readFileRow(row);
  }

  // ----- public website -----

  async function publicCatalog(){
    const list=await categories(query);
    const byId=new Map(list.map(item=>[item.id,item]));
    const projects=await query(
      'SELECT id,slug,title,category_id,description FROM website_projects WHERE published=1 ORDER BY sort_order,created_at'
    );
    const photos=projects.length?await query(
      `SELECT f.id,f.project_id,f.title,f.description FROM website_project_photos f
       JOIN website_projects p ON p.id=f.project_id WHERE p.published=1
       ORDER BY f.sort_order,f.created_at`
    ):[];
    const published=new Map();
    for(const row of projects){
      const category=byId.get(row.category_id);
      const main=category?.parentId?byId.get(category.parentId):category;
      published.set(row.category_id,(published.get(row.category_id)??0)+1);
      if(category?.parentId)published.set(category.parentId,(published.get(category.parentId)??0)+1);
      row.output={
        id:row.slug,title:row.title,description:row.description,
        category:category?.slug??'',categoryName:category?.name??'',
        type:main?.name??'',typeSlug:main?.slug??'',
        photos:photos.filter(photo=>photo.project_id===row.id)
          .map(photo=>({id:photo.id,title:photo.title,description:photo.description}))
      };
    }
    return {
      categories:list.map(({projectCount,sortOrder,...item})=>({...item,projectCount:published.get(item.id)??0})),
      projects:projects.map(row=>row.output).filter(item=>item.photos.length)
    };
  }

  return {
    overview,createCategory,updateCategory,deleteCategory,reorderCategories,
    project,createProject,updateProject,deleteProject,reorderProjects,
    addPhoto,updatePhoto,deletePhoto,reorderPhotos,
    photoFile,categoryImage,publicCatalog
  };
}

// ---------- routes ----------

const id36='([a-f0-9-]{36})';

/** Admin JSON routes under /api/admin/website-projects. */
export function websiteProjectsAdminRoute({service,path,method,read}){
  const base='/api/admin/website-projects';
  if(path!==base&&!path.startsWith(base+'/'))return undefined;
  const rest=path.slice(base.length);
  let m;
  if(rest===''&&method==='GET')return service.overview();
  if(rest==='/categories'&&method==='POST')return read().then(service.createCategory);
  if(rest==='/categories/reorder'&&method==='POST')return read().then(service.reorderCategories);
  if((m=new RegExp('^/categories/'+id36+'$').exec(rest))){
    if(method==='POST')return read().then(body=>service.updateCategory(m[1],body));
    if(method==='DELETE')return service.deleteCategory(m[1]);
  }
  if(rest==='/projects'&&method==='POST')return read().then(service.createProject);
  if(rest==='/projects/reorder'&&method==='POST')return read().then(service.reorderProjects);
  if((m=new RegExp('^/projects/'+id36+'$').exec(rest))){
    if(method==='GET')return service.project(m[1]);
    if(method==='POST')return read().then(body=>service.updateProject(m[1],body));
    if(method==='DELETE')return service.deleteProject(m[1]);
  }
  if((m=new RegExp('^/projects/'+id36+'/photos$').exec(rest))&&method==='POST'){
    return read().then(body=>service.addPhoto(m[1],body));
  }
  if((m=new RegExp('^/projects/'+id36+'/photos/reorder$').exec(rest))&&method==='POST'){
    return read().then(body=>service.reorderPhotos(m[1],body));
  }
  if((m=new RegExp('^/projects/'+id36+'/photos/'+id36+'$').exec(rest))){
    if(method==='POST')return read().then(body=>service.updatePhoto(m[1],m[2],body));
    if(method==='DELETE')return service.deletePhoto(m[1],m[2]);
  }
  if((m=new RegExp('^/(photo|category-image)/'+id36+'$').exec(rest))&&method==='GET'){
    const file=m[1]==='photo'?service.photoFile(m[2],{publicOnly:false}):service.categoryImage(m[2]);
    return file.then(result=>({mimeType:result.mimeType,data:result.bytes.toString('base64')}));
  }
  fail(404,'Not found.');
}

/** Request body limit for admin website-project routes. */
export function websiteProjectsBodyLimit(method,path){
  return method==='POST'&&/\/(photos|categories(\/[a-f0-9-]{36})?)$/.test(path)?7_500_000:100_000;
}

/** Public binary file paths: returns [kind,id] or null. */
export function websiteProjectFilePath(path){
  const m=/^\/api\/website-projects\/(photo|category-image)\/([a-f0-9-]{36})$/.exec(path);
  return m?[m[1],m[2]]:null;
}
