import { randomBytes } from 'node:crypto';
import { validateCategory } from './service-categories.mjs';
import {acquireMaintenanceLock,releaseMaintenanceLock} from './database-backups.mjs';
import {serviceNameKey,serviceTitle} from './service-names.mjs';
const fail = (status,message) => {throw Object.assign(new Error(message),{status});};
const integer = (v,max=1000000) => Number.isInteger(v)&&v>=0&&v<=max;
const str = (v,max=100) => typeof v==='string'&&v.trim().length>0&&v.length<=max;
const iconKeys=['','electrical','hvac','tools','landscaping','cleaning','pool','appliance','plumbing','contractor','carpet','garage','chimney','pest','windows','washing','snow','painting','shop'];
function validateIcon(value){if(!iconKeys.includes(value))fail(400,'Choose a supported service icon.');}
export async function importCatalogServices(db,entries){
  if(!Array.isArray(entries)||!entries.length||entries.length>200)fail(400,'Choose 1 to 200 services.');
  const rows=entries.map(item=>{
    if(!str(item?.title,80))fail(400,'Enter a service name up to 80 characters on each line.');
    const title=serviceTitle(item.title),icon=item.iconKey??'';
    if(!str(title,80))fail(400,'Enter a service name up to 80 characters on each line.');
    validateIcon(icon);
    return {title,icon,key:serviceNameKey(title)};
  });
  const c=await acquireMaintenanceLock(db,5);
  try{
    await c.beginTransaction();
    const [existing]=await c.execute('SELECT title FROM services WHERE archived_at IS NULL');
    const names=new Set(existing.map(row=>serviceNameKey(row.title)));
    let added=0;
    for(const {title,icon,key} of rows){
      if(names.has(key))continue;
      await c.execute(`INSERT INTO services
        (id,title,price_cents,active,short_description,estimated_duration_minutes,minimum_price_cents,currency,icon_key)
        VALUES (?,?,100,1,'',60,0,'CAD',?)`,['svc'+randomBytes(8).toString('hex'),title,icon]);
      names.add(key);added++;
    }
    await c.commit();
    return {added,skipped:rows.length-added};
  }catch(error){await c.rollback();throw error;}finally{await releaseMaintenanceLock(c);}
}
export async function catalogAdmin({path,method,read,run,db,categoriesEnabled=false,serviceLifecycle=false,serviceIcons=false}) {
  const match=/^\/api\/admin\/(services|add-ons|pricing-rules|taxes|coupons)(?:\/([A-Za-z0-9_-]{1,40}))?$/.exec(path);
  if(!match)return undefined;
  const [,kind,id]=match;
  const table={services:'services','add-ons':'add_ons','pricing-rules':'service_price_modifiers',taxes:'city_tax_rates',coupons:'coupons'}[kind];
  if(method==='GET'&&!id)return run(`SELECT * FROM ${table}${kind==='services'&&serviceLifecycle?' WHERE archived_at IS NULL':''}`);
  if(kind==='services'&&serviceLifecycle&&id&&method==='DELETE'){
    const c=await acquireMaintenanceLock(db,5);
    try{
      const [result]=await c.execute('UPDATE services SET active=0,archived_at=UTC_TIMESTAMP(6) WHERE id=? AND archived_at IS NULL',[id]);
      if(!result.affectedRows)fail(404,'Service unavailable.');
      return {deleted:true};
    }finally{await releaseMaintenanceLock(c);}
  }
  if(method!=='POST'||(!id&&kind!=='services'))return undefined;
  const b=await read();
  if(kind==='services') {
    if(b.iconKey!==undefined){validateIcon(b.iconKey);if(!serviceIcons&&b.iconKey)fail(503,'Service icons require migration 024.');}
    if (b.categoryId !== undefined && !categoriesEnabled) fail(503,'Service categories are awaiting database migration 005.');
    if(!['Active','Inactive'].includes(b.status)||(b.priceCents!==undefined&&(!integer(b.priceCents)||b.priceCents<100)))fail(400,'Check price and status.');
    if((!id||b.title!=null)&&!str(b.title,80))fail(400,'Enter a service name (up to 80 characters).');
    if(b.minimumPriceCents!=null&&!integer(b.minimumPriceCents))fail(400,'Invalid minimum price.');
    if(b.estimatedDurationMinutes!=null&&(!integer(b.estimatedDurationMinutes,14400)||b.estimatedDurationMinutes<1))fail(400,'Invalid duration.');
    if(b.shortDescription!=null&&(typeof b.shortDescription!=='string'||b.shortDescription.length>300))fail(400,'Invalid description.');
    if(b.imageUrl!=null&&(typeof b.imageUrl!=='string'||b.imageUrl.length>500||b.imageUrl&&!/^https:\/\//.test(b.imageUrl)&&!/^\/api\/service-images\/[a-f0-9]{64}\.(jpg|png|webp)$/.test(b.imageUrl)))fail(400,'Use an HTTPS image URL.');
    if(b.title!=null){
      b.title=serviceTitle(b.title);
      if(!str(b.title,80))fail(400,'Enter a service name (up to 80 characters).');
    }
    const lock=serviceLifecycle?await acquireMaintenanceLock(db,5):null;
    const write=lock?async(sql,...args)=>(await lock.execute(sql,args))[0]:run;
    try {
    if(lock){
      const rows=await write('SELECT id,title FROM services WHERE archived_at IS NULL');
      if(id&&!rows.some(row=>row.id===id))fail(404,'Service unavailable.');
      if(b.title!=null&&rows.some(row=>row.id!==id&&serviceNameKey(row.title)===serviceNameKey(b.title)))
        fail(409,'A service with this name already exists.');
    }
    if(!id){
      if (b.categoryId !== undefined) await validateCategory(b.categoryId, write);
      const serviceId='svc'+randomBytes(8).toString('hex');
      const optional=[];
      if(b.categoryId!==undefined)optional.push(['category_id',b.categoryId]);
      if(serviceIcons&&b.iconKey!==undefined)optional.push(['icon_key',b.iconKey]);
      await write(`INSERT INTO services (id,title,price_cents,active,short_description,image_url,estimated_duration_minutes,minimum_price_cents,currency${optional.map(([column])=>','+column).join('')})
        VALUES (?,?,?,?,?,?,?,?,?${',?'.repeat(optional.length)})`,serviceId,b.title.trim(),b.priceCents??100,Number(b.status==='Active'),b.shortDescription??'',b.imageUrl||null,b.estimatedDurationMinutes??60,b.minimumPriceCents??0,'CAD',...optional.map(([,value])=>value));
      return {saved:true,id:serviceId};
    }
    // Renaming a catalog entry also preserves legacy primary-service matching.
    const connection=lock||(db ? await db.getConnection() : null);
    const execute=connection ? async(sql,...args)=>(await connection.execute(sql,args))[0] : run;
    try {
      if(connection)await connection.beginTransaction();
      if (b.categoryId !== undefined) await validateCategory(b.categoryId, execute);
      if(b.title!=null){
        const [existing]=await execute('SELECT title FROM services WHERE id=? FOR UPDATE',id);
        if(!existing)fail(404,'Service unavailable.');
        await execute('UPDATE users SET service=? WHERE contractor=1 AND LOWER(service)=LOWER(?)',b.title.trim(),existing.title);
      }
      const r=await execute(`UPDATE services SET active=?,price_cents=COALESCE(?,price_cents),title=COALESCE(?,title),
        minimum_price_cents=COALESCE(?,minimum_price_cents),estimated_duration_minutes=COALESCE(?,estimated_duration_minutes),
        short_description=COALESCE(?,short_description),image_url=COALESCE(?,image_url) WHERE id=?`,
        Number(b.status==='Active'),b.priceCents??null,b.title?.trim()??null,b.minimumPriceCents??null,b.estimatedDurationMinutes??null,b.shortDescription??null,b.imageUrl??null,id);
      if(!r.affectedRows)fail(404,'Service unavailable.');
      if (b.categoryId !== undefined) await execute('UPDATE services SET category_id=? WHERE id=?', b.categoryId, id);
      if (serviceIcons&&b.iconKey!==undefined) await execute('UPDATE services SET icon_key=? WHERE id=?',b.iconKey,id);
      if(connection)await connection.commit();
      return {saved:true};
    }catch(e){if(connection)await connection.rollback();throw e;}finally{if(!lock)connection?.release();}
    }finally{if(lock)await releaseMaintenanceLock(lock);}
  }
  if(kind==='taxes') {
    if(!/^\d+$/.test(id)||!integer(b.rateBps,10000))fail(400,'Check city and tax rate.');
    await run('INSERT INTO city_tax_rates (city_id,rate_bps) VALUES (?,?) ON DUPLICATE KEY UPDATE rate_bps=?',Number(id),b.rateBps,b.rateBps);return {saved:true};
  }
  if(typeof b.active!=='boolean')fail(400,'Choose an active status.');
  if(kind==='coupons') {
    if(!/^[A-Z0-9_-]+$/.test(id)||!integer(b.discountBps,10000)||b.maxUses!=null&&!integer(b.maxUses,100000000)||b.expiresAt!=null&&!Number.isFinite(Date.parse(b.expiresAt)))fail(400,'Check coupon fields.');
    if(id==='EDEN10'&&(b.discountBps!==1000||!b.active||b.maxUses!=null||b.expiresAt!=null))fail(400,'EDEN10 must retain its existing unlimited 10% behavior.');
    await run(`INSERT INTO coupons (code,discount_bps,active,expires_at,max_uses) VALUES (?,?,?,?,?)
      ON DUPLICATE KEY UPDATE discount_bps=?,active=?,expires_at=?,max_uses=?`,id,b.discountBps,b.active,b.expiresAt?new Date(b.expiresAt):null,b.maxUses??null,b.discountBps,b.active,b.expiresAt?new Date(b.expiresAt):null,b.maxUses??null);
    return {saved:true};
  }
  if(!str(b.serviceId,20)||!integer(b.priceCents))fail(400,'Check service and price.');
  if(kind==='add-ons') {
    if(!str(b.name))fail(400,'Enter an add-on name.');
    if(id==='snow-walkway'&&(b.serviceId!=='snow'||b.priceCents!==1200||!b.active))fail(400,'Existing walkway behavior must remain unchanged.');
    await run(`INSERT INTO add_ons (id,service_id,name,price_cents,active) VALUES (?,?,?,?,?)
      ON DUPLICATE KEY UPDATE service_id=?,name=?,price_cents=?,active=?`,id,b.serviceId,b.name.trim(),b.priceCents,b.active,b.serviceId,b.name.trim(),b.priceCents,b.active);
  } else {
    const choices={property_size:['Standard','Small','Medium','Large'],driveway_size:['small','medium','large'],snow_depth:['light','moderate','heavy']};
    if(!choices[b.dimension]?.includes(b.choice)||['snow','lawn','cleaning'].includes(b.serviceId))fail(400,'Choose a supported modifier for an added service.');
    await run(`INSERT INTO service_price_modifiers (service_id,dimension,choice,price_cents,active) VALUES (?,?,?,?,?)
      ON DUPLICATE KEY UPDATE price_cents=?,active=?`,b.serviceId,b.dimension,b.choice,b.priceCents,b.active,b.priceCents,b.active);
  }
  return {saved:true};
}

export async function contractorServices({method,user,read,run,db}) {
  if(user.role!=='contractor')fail(403,'Switch to contractor mode.');
  if(method==='GET')return {serviceIds:(await run('SELECT service_id FROM contractor_services WHERE user_id=?',user.id)).map(r=>r.service_id)};
  if(method!=='POST')fail(405,'Use GET or POST.');
  const {serviceIds}=await read();
  if(!Array.isArray(serviceIds)||serviceIds.length>50||serviceIds.some(id=>!str(id,20))||new Set(serviceIds).size!==serviceIds.length)fail(400,'Choose valid services.');
  const c=await db.getConnection();
  try{await c.beginTransaction();
    for(const id of serviceIds){const [[s]]=await c.execute('SELECT id FROM services WHERE id=? AND active=1',[id]);if(!s)fail(400,'A selected service is unavailable.');}
    await c.execute('DELETE FROM contractor_services WHERE user_id=?',[user.id]);
    for(const id of serviceIds)await c.execute('INSERT INTO contractor_services (user_id,service_id) VALUES (?,?)',[user.id,id]);
    await c.commit();return {saved:true};
  }catch(e){await c.rollback();throw e;}finally{c.release();}
}
