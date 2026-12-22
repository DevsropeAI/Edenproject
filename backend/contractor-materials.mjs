import {createHash,randomUUID} from 'node:crypto';

const idPattern=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const imagePattern=/^\/api\/service-images\/[a-f0-9]{64}\.(?:jpg|png|webp)$/;
const statuses=['New','Confirmed','Fulfilled','Cancelled'];
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
function text(value,label,max,required=true){
  const result=typeof value==='string'?value.trim():'';
  if((required&&!result)||result.length>max)fail(400,'Enter a valid '+label+'.');
  return result;
}
const visible=` FROM contractor_materials m
  JOIN users u ON u.id=m.contractor_id AND u.contractor=1 AND u.blocked=0
  JOIN contractor_public_profiles p ON p.contractor_id=u.id AND p.published=1
  JOIN contractor_showcase_profiles s ON s.contractor_id=u.id WHERE m.published=1`;
const fields=`m.id,m.name,m.brand,m.category,m.description,m.unit,m.price_cents AS priceCents,
  m.image_url AS imageUrl,m.published`;
const publicFields=fields+',p.slug,s.business_name AS supplier';

export function createContractorMaterials(db){
  const query=async(sql,...params)=>(await db.execute(sql,params))[0];
  async function owner(id){
    const [row]=await query('SELECT id FROM users WHERE id=? AND contractor=1 AND blocked=0',id);
    if(!row)fail(404,'Supplier unavailable.');
  }
  async function catalog(slug){
    return {materials:await query('SELECT '+publicFields+visible+(slug?' AND p.slug=?':'')+
      ' ORDER BY m.category,m.name,m.id',...(slug?[slug]:[]))};
  }
  async function get(id){
    const [row]=await query('SELECT '+publicFields+visible+' AND m.id=?',id);
    if(!row)fail(404,'Material unavailable.');
    return row;
  }
  async function admin(ownerId){
    await owner(ownerId);
    const [materials,orders]=await Promise.all([
      query('SELECT '+fields+' FROM contractor_materials m WHERE m.contractor_id=? ORDER BY m.name,m.id',ownerId),
      query(`SELECT id,item_name AS name,brand,unit,unit_price_cents AS priceCents,quantity,
        customer_name AS customer,email,phone,destination,notes,status,created_at AS createdAt
        FROM contractor_material_orders WHERE contractor_id=? ORDER BY created_at DESC,id DESC LIMIT 500`,ownerId),
    ]);
    return {materials,orders,statuses};
  }
  async function save(ownerId,id,body){
    await owner(ownerId);
    if(!body||typeof body!=='object')fail(400,'Enter the material details.');
    const {priceCents,published}=body;
    if(!Number.isSafeInteger(priceCents)||priceCents<0||priceCents>100_000_000||typeof published!=='boolean'){
      fail(400,'Enter a valid CAD price and publication status.');
    }
    const image=text(body.imageUrl,'image',160,false);
    if(image&&!imagePattern.test(image))fail(400,'Upload a valid material image.');
    const values=[text(body.name,'name',160),text(body.brand,'brand',120),
      text(body.category,'category',120),text(body.description,'description',2000,false),
      text(body.unit,'unit',60),priceCents,image,Number(published)];
    if(id){
      const result=await query(`UPDATE contractor_materials SET name=?,brand=?,category=?,description=?,unit=?,
        price_cents=?,image_url=?,published=? WHERE id=? AND contractor_id=?`,...values,id,ownerId);
      if(!result.affectedRows)fail(404,'Material unavailable.');
    }else{
      if(body.imageImport===true){
        if(!image||priceCents!==0)fail(400,'Import each material with a photo and set its price after importing.');
        const hash=createHash('sha256').update(JSON.stringify([ownerId,values[0],image])).digest('hex').slice(0,32);
        id=[hash.slice(0,8),hash.slice(8,12),hash.slice(12,16),hash.slice(16,20),hash.slice(20)].join('-');
        await query(`INSERT INTO contractor_materials
          (id,contractor_id,name,brand,category,description,unit,price_cents,image_url,published)
          VALUES (?,?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE published=IF(?,1,published)`,id,ownerId,...values,Number(published));
        return {id};
      }
      id=randomUUID();
      await query(`INSERT INTO contractor_materials
        (id,contractor_id,name,brand,category,description,unit,price_cents,image_url,published)
        VALUES (?,?,?,?,?,?,?,?,?,?)`,id,ownerId,...values);
    }
    return {id};
  }
  async function publishAll(ownerId){
    await owner(ownerId);
    const result=await query('UPDATE contractor_materials SET published=1 WHERE contractor_id=? AND published=0',ownerId);
    return {published:result.affectedRows};
  }
  async function order(id,body){
    if(!body||typeof body!=='object')fail(400,'Enter the order details.');
    const requestId=text(body.id,'order reference',36);
    const email=text(body.email,'email',200).toLowerCase();
    const phone=text(body.phone,'phone',35);
    const {quantity,priceCents}=body;
    if(!idPattern.test(requestId)||!/^([^\s@]+)@[^\s@]+\.[^\s@]+$/.test(email)||!/^[+\d ().-]{7,35}$/.test(phone)||
      !Number.isSafeInteger(quantity)||quantity<1||quantity>999||!Number.isSafeInteger(priceCents)||priceCents<1){
      fail(400,'Check the quantity and contact details.');
    }
    const name=text(body.name,'name',120);
    const destination=text(body.destination,'pickup or delivery details',240);
    const notes=text(body.notes,'notes',1000,false);
    const found=async()=>{
      const [row]=await query('SELECT material_id AS material,quantity,email,unit_price_cents AS priceCents FROM contractor_material_orders WHERE id=?',requestId);
      if(!row)return null;
      if(row.material!==id||row.quantity!==quantity||row.email!==email||row.priceCents!==priceCents){
        fail(409,'This order reference was already used. Start a new order.');
      }
      return {id:requestId};
    };
    const previous=await found();
    if(previous)return previous;
    try{
      const result=await query(`INSERT INTO contractor_material_orders
        (id,contractor_id,material_id,item_name,brand,unit,unit_price_cents,quantity,customer_name,email,phone,destination,notes)
        SELECT ?,m.contractor_id,m.id,m.name,m.brand,m.unit,m.price_cents,?,?,?,?,?,?`+
        visible+' AND m.id=? AND m.price_cents=?',
        requestId,quantity,name,email,phone,destination,notes,id,priceCents);
      if(result.affectedRows)return {id:requestId};
    }catch(error){
      if(error.code!=='ER_DUP_ENTRY')throw error;
      const existing=await found();
      if(existing)return existing;
      throw error;
    }
    await get(id);
    fail(409,'The price changed. Reload the material page before ordering.');
  }
  async function updateOrder(ownerId,id,status){
    if(!statuses.includes(status))fail(400,'Choose a valid order status.');
    const result=await query('UPDATE contractor_material_orders SET status=? WHERE id=? AND contractor_id=?',status,id,ownerId);
    if(!result.affectedRows)fail(404,'Order unavailable.');
    return {saved:true};
  }
  return {catalog,get,admin,save,publishAll,order,updateOrder};
}
