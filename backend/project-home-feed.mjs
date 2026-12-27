const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
const uuid=value=>typeof value==='string'&&/^[a-f0-9-]{36}$/.test(value);
const parse=value=>typeof value==='string'?JSON.parse(value):value;

export function createProjectHomeFeed({db,photoTitles=false,projectTags=false}){
  const run=async(sql,...args)=>(await db.execute(sql,args))[0];
  const source=` FROM contractor_showcase_projects j
    JOIN contractor_showcase_profiles s ON s.contractor_id=j.contractor_id
    JOIN contractor_public_profiles p ON p.contractor_id=j.contractor_id
    JOIN users u ON u.id=j.contractor_id AND u.contractor=1 AND u.blocked=0`;
  const fields='j.id,j.name,j.contractor_id AS contractorId,s.business_name AS contractorName,s.business_category AS category,p.slug,p.published';

  async function photos(projects,query=run){
    if(!projects.length)return [];
    return query(`SELECT id,owner_id AS projectId,contractor_id AS contractorId${photoTitles?',photo_title AS caption':''}
      FROM contractor_showcase_media WHERE owner_id IN (${projects.map(()=>'?').join(',')})
      AND owner_type IN ('project_cover','project_image') AND media_type='image'
      ORDER BY (owner_type='project_cover') DESC,sort_order,created_at,id`,...projects.map(item=>item.id));
  }
  function gallery(project,media){
    return media.filter(photo=>photo.projectId===project.id&&photo.contractorId===project.contractorId).map(photo=>({
      id:photo.id,caption:photo.caption||'',url:'/api/public-contractors/'+project.slug+'/media/'+photo.id,
    }));
  }
  async function catalogue(params){
    const ids=params.get('ids')?.split(',');
    if(ids&&(ids.length>25||ids.some(id=>!uuid(id))))fail(400,'Choose valid projects.');
    const q=String(params.get('q')||'').trim().slice(0,150);
    const page=Number(params.get('page')||0);
    if(!Number.isSafeInteger(page)||page<0||page>100000)fail(400,'Choose a valid page.');
    const terms=q.toLowerCase().split(/\s+/).filter(Boolean);
    const conditions=terms.map(()=>` AND LOWER(CONCAT_WS(' ',j.name,s.business_name,s.business_category${projectTags?',CAST(j.tags AS CHAR)':''})) LIKE ? ESCAPE '='`).join('');
    const rows=await run('SELECT '+fields+source+' WHERE 1=1'+(ids?' AND j.id IN ('+ids.map(()=>'?').join(',')+')':conditions)+' ORDER BY s.business_name,j.name,j.id LIMIT 26 OFFSET '+page*25,
      ...(ids??terms.map(term=>'%'+term.replace(/[=%_]/g,value=>'='+value)+'%')));
    const projects=rows.slice(0,25),media=await photos(projects);
    return {projects:projects.map(project=>({...project,published:Boolean(project.published),photos:gallery(project,media)})),hasMore:rows.length>25,page};
  }

  async function save(body){
    if(!Array.isArray(body?.projects)||!body.projects.length||body.projects.length>25)fail(400,'Choose between 1 and 25 projects per save.');
    const selected=new Set();
    for(const item of body.projects){
      if(!uuid(item.projectId)||selected.has(item.projectId)||!Array.isArray(item.photoIds)||!item.photoIds.length||item.photoIds.length>4||
        item.photoIds.some(id=>!uuid(id))||new Set(item.photoIds).size!==item.photoIds.length||typeof item.active!=='boolean'||
        !Number.isSafeInteger(item.sortOrder)||Math.abs(item.sortOrder)>100000||typeof item.title!=='string'||!item.title.trim()||item.title.length>180||
        typeof item.caption!=='string'||item.caption.length>500||item.id!=null&&(!Number.isSafeInteger(item.id)||item.id<1))fail(400,'Check the selected projects, preview photos and headings.');
      selected.add(item.projectId);
    }
    const c=await db.getConnection();let locked=false;
    try{
      const [[lock]]=await c.query("SELECT GET_LOCK(CONCAT(DATABASE(), ':home-project-feed'),10) AS acquired");
      if(Number(lock.acquired)!==1)fail(409,'Another feed update is running. Try again.');
      locked=true;await c.beginTransaction();
      const query=async(sql,...args)=>(await c.execute(sql,args))[0];
      const projects=await query('SELECT '+fields+source+' WHERE j.id IN ('+body.projects.map(()=>'?').join(',')+') FOR UPDATE',...selected);
      const media=await photos(projects,query),saved=[];
      for(const item of body.projects){
        const project=projects.find(project=>project.id===item.projectId);
        if(!project)fail(404,'One of the selected projects is no longer available.');
        if(item.active&&!project.published)fail(409,'Publish '+project.contractorName+'’s profile before featuring its project.');
        const all=gallery(project,media);
        const preview=item.photoIds.map(id=>all.find(photo=>photo.id===id));
        if(preview.some(photo=>!photo))fail(400,'A preview photo does not belong to the selected project.');
        const refs=preview.map(photo=>({...photo,source:'contractor-project',projectId:project.id,contractorId:project.contractorId}));
        let id=item.id;
        if(!id){
          const [existing]=await query(`SELECT id FROM home_content WHERE kind='idea'
            AND JSON_UNQUOTE(JSON_EXTRACT(media,'$[0].source'))='contractor-project'
            AND JSON_UNQUOTE(JSON_EXTRACT(media,'$[0].projectId'))=? ORDER BY id DESC LIMIT 1 FOR UPDATE`,project.id);
          id=existing?.id;
        }
        const args=[item.title.trim(),item.caption.trim(),JSON.stringify(refs),Number(item.active),item.sortOrder];
        if(id){
          const result=await query("UPDATE home_content SET kind='idea',title=?,caption=?,cover_url='',media=?,body='[]',active=?,sort_order=? WHERE id=? AND kind='idea'",...args,id);
          if(!result.affectedRows)fail(404,'Home post unavailable.');
        }else{
          const result=await query("INSERT INTO home_content (kind,title,caption,cover_url,media,body,active,sort_order) VALUES ('idea',?,?,'',?,'[]',?,?)",...args);
          id=result.insertId;
        }
        saved.push({projectId:project.id,id});
      }
      await c.commit();return {saved:true,posts:saved};
    }catch(error){await c.rollback();throw error;}
    finally{try{if(locked)await c.query("SELECT RELEASE_LOCK(CONCAT(DATABASE(), ':home-project-feed'))");}finally{c.release();}}
  }

  async function hydrate(posts){
    const ids=[...new Set(posts.flatMap(post=>post.media?.[0]?.source==='contractor-project'?[post.media[0].projectId]:[]))];
    if(!ids.length)return posts;
    const projects=await run('SELECT '+fields+source+' WHERE p.published=1 AND j.id IN ('+ids.map(()=>'?').join(',')+')',...ids);
    const media=await photos(projects);
    return posts.flatMap(post=>{
      const ref=post.media?.[0];
      if(ref?.source!=='contractor-project')return [post];
      const project=projects.find(item=>item.id===ref.projectId&&item.contractorId===ref.contractorId);
      if(!project)return [];
      const all=gallery(project,media);
      if(!all.length)return [];
      let preview=post.media.flatMap(ref=>{
        const photo=all.find(photo=>photo.id===ref.id);
        return photo?[{...ref,...photo}]:[];
      });
      if(!preview.length)preview=all.slice(0,4);
      const saved=post.mediaId?all.find(photo=>photo.id===post.mediaId):null;
      if(post.mediaId&&!saved)return [];
      if(saved&&!preview.some(photo=>photo.id===saved.id))preview.push(saved);
      return [{...post,media:preview,project:{id:project.id,name:project.name,description:post.caption,photos:all,
        contractor:{name:project.contractorName,slug:project.slug,category:project.category}}}];
    });
  }

  async function feed(params){
    const page=Number(params.get('page')||0);
    if(!Number.isSafeInteger(page)||page<0||page>100000)fail(400,'Choose a valid page.');
    const rows=await run(`SELECT * FROM home_content WHERE active=1 AND (kind='blog' OR
      JSON_UNQUOTE(JSON_EXTRACT(media,'$[0].source'))='contractor-project') ORDER BY sort_order,id DESC LIMIT 26 OFFSET `+page*25);
    const items=await hydrate(rows.slice(0,25).map(row=>({id:row.id,kind:row.kind,title:row.title,caption:row.caption,
      coverUrl:row.cover_url,media:parse(row.media),body:[],active:true,sortOrder:row.sort_order})));
    return {items,hasMore:rows.length>25,page};
  }
  return {catalogue,save,hydrate,feed};
}
