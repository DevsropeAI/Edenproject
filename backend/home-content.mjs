const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
const parse=x=>typeof x==='string'?JSON.parse(x):x;
const imageUrl=value=>typeof value==='string'&&value.length<=500&&(!value||/^https:\/\//.test(value)||/^\/api\/service-images\/[a-f0-9]{64}\.(jpg|png|webp)$/.test(value));
export function validateHomeContent(input){
  const text=(key,max,required=false)=>{const value=input[key]??'';if(typeof value!=='string'||value.length>max||required&&!value.trim())fail(400,'Check '+key+'.');return value.trim();};
  if(!['idea','blog'].includes(input.kind))fail(400,'Choose a photo post or blog.');
  if(typeof input.active!=='boolean'||!Number.isInteger(input.sortOrder)||Math.abs(input.sortOrder)>100000)fail(400,'Check publication status and order.');
  if(!imageUrl(input.coverUrl??''))fail(400,'Choose a valid cover picture.');
  if(!Array.isArray(input.media)||input.media.length>20||!Array.isArray(input.body)||input.body.length>60)fail(400,'Too many photos or article blocks.');
  const ids=new Set();
  const media=input.media.map(photo=>{
    if(!photo||typeof photo.id!=='string'||!/^[A-Za-z0-9_-]{1,40}$/.test(photo.id)||ids.has(photo.id)||!imageUrl(photo.url)||typeof photo.caption!=='string'||photo.caption.length>300)fail(400,'Check each picture and caption.');
    ids.add(photo.id);return {id:photo.id,url:photo.url,caption:photo.caption.trim()};
  });
  if(input.kind==='idea'&&!media.length)fail(400,'Add at least one picture slot to the photo post.');
  const body=input.body.map(block=>{
    if(block?.type==='paragraph'&&typeof block.text==='string'&&block.text.trim()&&block.text.length<=12000)return {type:'paragraph',text:block.text.trim()};
    if(block?.type==='image'&&imageUrl(block.url)&&typeof block.caption==='string'&&block.caption.length<=300)return {type:'image',url:block.url,caption:block.caption.trim()};
    fail(400,'Check the article paragraphs and pictures.');
  });
  if(input.kind==='blog'&&!body.some(block=>block.type==='paragraph'))fail(400,'Add at least one paragraph to the blog.');
  return {kind:input.kind,title:text('title',180,true),caption:text('caption',500),coverUrl:input.coverUrl??'',media,body,active:input.active,sortOrder:input.sortOrder};
}
const output=row=>({id:row.id,kind:row.kind,title:row.title,caption:row.caption,coverUrl:row.cover_url,media:parse(row.media),body:parse(row.body),active:!!row.active,sortOrder:row.sort_order,createdAt:row.created_at,updatedAt:row.updated_at});
export function createHomeContent(run,{hydrate=async posts=>posts}={}){
  async function ready(){
    const rows=await run("SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('home_content','home_saved_content')");
    return rows.length===2;
  }
  return {async route({path,method,user,admin=false,publicRead=false,read}){
    const root=admin?'/api/admin/home-content':'/api/home-content';
    const savedPath='/api/home-saved';
    if(!path.startsWith(root)&&!( !admin&&path===savedPath))return undefined;
    if(!admin&&user?.role!=='customer'&&!(publicRead&&method==='GET'&&path!==savedPath))fail(403,'Customer sign-in is required.');
    if(!await ready())fail(503,'Home content is awaiting database migration 008.');
    if(path===savedPath){
      if(method==='GET'){
        const rows=await run('SELECT c.*,s.media_id FROM home_saved_content s JOIN home_content c ON c.id=s.content_id WHERE s.user_id=? AND c.active=1 ORDER BY s.created_at DESC LIMIT 200',user.id);
        return hydrate(rows.filter(row=>row.kind==='blog'||parse(row.media)?.[0]?.source==='contractor-project'||parse(row.media).some(photo=>photo.id===row.media_id))
          .map(row=>({...output(row),body:[],mediaId:row.media_id})));
      }
      if(!['POST','DELETE'].includes(method))fail(405,'Method not allowed.');
      const b=await read();
      if(!Number.isSafeInteger(b.contentId)||b.contentId<1||typeof b.mediaId!=='string'||!/^[A-Za-z0-9_-]{1,40}$/.test(b.mediaId))fail(400,'Choose a valid saved item.');
      const saving=method==='POST'&&b.saved!==false;
      if(saving){
        const [row]=await run('SELECT * FROM home_content WHERE id=? AND active=1',b.contentId);
        if(!row)fail(404,'This post is no longer available.');
        const [post]=await hydrate([output(row)]);
        if(!post)fail(404,'This project is no longer available.');
        const allowed=post.project?.photos??post.media;
        if(row.kind==='blog'?b.mediaId!=='article':!allowed.some(photo=>photo.id===b.mediaId))fail(400,'Choose a valid picture.');
        await run('INSERT IGNORE INTO home_saved_content (user_id,content_id,media_id) VALUES (?,?,?)',user.id,b.contentId,b.mediaId);
      }else await run('DELETE FROM home_saved_content WHERE user_id=? AND content_id=? AND media_id=?',user.id,b.contentId,b.mediaId);
      return {saved:saving};
    }
    const suffix=path.slice(root.length);
    if(suffix&&!/^\/[1-9]\d{0,9}$/.test(suffix))fail(404,'Content unavailable.');
    const id=suffix?Number(suffix.slice(1)):null;
    if(method==='GET'){
      const rows=id?await run('SELECT * FROM home_content WHERE id=?'+(admin?'':' AND active=1'),id):await run('SELECT * FROM home_content'+(admin?'':' WHERE active=1')+' ORDER BY sort_order,id DESC LIMIT 100');
      if(id&&!rows.length)fail(404,'Content unavailable.');
      if(admin)return id?output(rows[0]):rows.map(row=>({...output(row),body:[]}));
      const posts=await hydrate(rows.map(row=>id?output(row):({...output(row),body:[]})));
      if(id&&!posts.length)fail(404,'Content unavailable.');
      return id?posts[0]:posts;
    }
    if(!admin||method!=='POST')fail(405,'Method not allowed.');
    const b=validateHomeContent(await read());
    const args=[b.kind,b.title,b.caption,b.coverUrl,JSON.stringify(b.media),JSON.stringify(b.body),Number(b.active),b.sortOrder];
    if(id){
      const result=await run('UPDATE home_content SET kind=?,title=?,caption=?,cover_url=?,media=?,body=?,active=?,sort_order=? WHERE id=?',...args,id);
      if(!result.affectedRows)fail(404,'Content unavailable.');return {saved:true,id};
    }
    const result=await run('INSERT INTO home_content (kind,title,caption,cover_url,media,body,active,sort_order) VALUES (?,?,?,?,?,?,?,?)',...args);
    return {saved:true,id:result.insertId};
  }};
}
