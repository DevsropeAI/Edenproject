const fail=(status,message)=>{
  throw Object.assign(new Error(message),{status});
};

export function validateContractorResource(input){
  if(!input||typeof input!=='object'||Array.isArray(input))
    fail(400,'Invalid resource.');

  const text=(key,max,required=false)=>{
    const value=input[key]??'';
    if(typeof value!=='string'||value.length>max||(required&&!value.trim()))
      fail(400,'Check '+key+'.');
    return value.trim();
  };

  if(!['library','training'].includes(input.kind))
    fail(400,'Choose Library or Training.');

  if(typeof input.active!=='boolean'||
     !Number.isInteger(input.sortOrder)||
     Math.abs(input.sortOrder)>100000)
    fail(400,'Invalid publication settings.');

  const imageUrl=text('imageUrl',500,true);
  if(!/^\/api\/service-images\/[a-f0-9]{64}\.(jpg|png|webp)$/.test(imageUrl))
    fail(400,'Upload a valid resource image.');

  const linkUrl=text('linkUrl',1000);
  if(linkUrl){
    let url;
    try{url=new URL(linkUrl);}catch{fail(400,'Invalid link.');}
    if(url.protocol!=='https:'||url.username||url.password)
      fail(400,'Use a valid HTTPS link.');
  }

  return {
    kind:input.kind,
    title:text('title',180,true),
    category:text('category',120),
    description:text('description',12000),
    imageUrl,
    linkUrl,
    active:input.active,
    sortOrder:input.sortOrder
  };
}

const fields=`id,kind,title,category,description,
image_url AS imageUrl,link_url AS linkUrl,
active,sort_order AS sortOrder`;

const output=row=>({...row,active:!!row.active});

export function createContractorResources(run){
  return {
    async route({path,method,user,admin=false,read}){
      const root=admin?'/api/admin/contractor-resources':'/api/contractor-resources';

      if(!admin&&!['contractor','team_member'].includes(user?.role))
        fail(403,'Contractor sign-in required.');

      const suffix=path.slice(root.length);
      if(path!==root&&!/^\/[1-9]\d{0,9}$/.test(suffix))
        fail(404,'Resource not found.');

      const id=suffix?Number(suffix.slice(1)):null;

      const ready=await run(
        "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='contractor_resources'"
      );
      if(!ready.length)fail(503,'Resources are awaiting database migration.');

      if(method==='GET'){
        const conditions=[];
        const args=[];
        if(!admin)conditions.push('active=1');
        if(id){conditions.push('id=?');args.push(id);}

        const rows=await run(
          'SELECT '+fields+' FROM contractor_resources'+
          (conditions.length?' WHERE '+conditions.join(' AND '):'')+
          ' ORDER BY sort_order,id DESC LIMIT 500',
          ...args
        );

        if(id&&!rows.length)fail(404,'Resource not found.');
        return id?output(rows[0]):{items:rows.map(output)};
      }

      if(!admin)fail(405,'Method not allowed.');

      if(method==='DELETE'&&id){
        const result=await run(
          'DELETE FROM contractor_resources WHERE id=?',id
        );
        if(!result.affectedRows)fail(404,'Resource not found.');
        return {deleted:true};
      }

      if(method!=='POST')fail(405,'Method not allowed.');

      const b=validateContractorResource(await read());
      const args=[
        b.kind,b.title,b.category,b.description,
        b.imageUrl,b.linkUrl,Number(b.active),b.sortOrder
      ];

      if(id){
        const result=await run(
          'UPDATE contractor_resources SET kind=?,title=?,category=?,description=?,image_url=?,link_url=?,active=?,sort_order=? WHERE id=?',
          ...args,id
        );
        if(!result.affectedRows)fail(404,'Resource not found.');
        return {saved:true,id};
      }

      const result=await run(
        'INSERT INTO contractor_resources (kind,title,category,description,image_url,link_url,active,sort_order) VALUES (?,?,?,?,?,?,?,?)',
        ...args
      );

      return {saved:true,id:result.insertId};
    }
  };
}