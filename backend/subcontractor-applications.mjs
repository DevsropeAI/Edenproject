import {createHash,randomUUID} from 'node:crypto';

const statuses=new Set([
  'new','contacted','onboarded','closed'
]);

function invalid(message,status=400){
  throw Object.assign(Error(message),{status});
}

export function validateSubcontractorApplication(body){
  const name=typeof body.name==='string'
    ?body.name.trim():'';

  const email=typeof body.email==='string'
    ?body.email.trim().toLowerCase():'';

  const phone=body.phone==null
    ?''
    :typeof body.phone==='string'
      ?body.phone.trim()
      :null;

  if(!name||name.length>100){
    invalid('Enter a valid full name.');
  }

  if(email.length>254||
     !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){
    invalid('Enter a valid email address.');
  }

  if(
    phone===null||
    phone.length>35||
    (
      phone&&(
        !/^[+\d().\s-]+$/.test(phone)||
        phone.replace(/\D/g,'').length<7||
        phone.replace(/\D/g,'').length>15
      )
    )
  ){
    invalid('Enter a valid phone number or leave it blank.');
  }

  if(
    !Array.isArray(body.serviceIds)||
    body.serviceIds.length<1||
    body.serviceIds.length>50||
    body.serviceIds.some(id=>
      typeof id!=='string'||!id.trim()||id.length>20
    )
  ){
    invalid('Select between 1 and 50 professional services.');
  }

  const serviceIds=[...new Set(body.serviceIds)].sort();

  if(serviceIds.length!==body.serviceIds.length){
    invalid('Choose unique services.');
  }

  return {
    name,
    email,
    phone:phone||null,
    serviceIds
  };
}

export function createSubcontractorApplications(db){
  const rows=async(sql,args=[])=>
    (await db.execute(sql,args))[0];

  async function submit(body){
    const {
      name,email,phone,serviceIds
    }=validateSubcontractorApplication(body);

    const catalog=await rows(
      'SELECT id,title FROM services WHERE active=1 AND id IN ('+
      serviceIds.map(()=>'?').join(',')+')',
      serviceIds
    );

    const byId=new Map(
      catalog.map(s=>[String(s.id),s.title])
    );

    if(serviceIds.some(id=>!byId.has(id))){
      invalid('A selected service is no longer available. Refresh the service list.');
    }

    const selected=serviceIds.map(id=>({
      id,
      title:byId.get(id)
    }));

    const requestKey=createHash('sha256')
      .update(JSON.stringify([name,email,phone,serviceIds]))
      .digest('hex');

    const now=Date.now();

    try{
      await rows(`
        INSERT INTO subcontractor_applications
          (id,request_key,name,email,phone,services,status,
           created_at_ms,updated_at_ms)
        VALUES (?,?,?,?,?,?,?,?,?)
      `,[
        randomUUID(),
        requestKey,
        name,
        email,
        phone,
        JSON.stringify(selected),
        'new',
        now,
        now
      ]);
    }catch(error){
      // Repeated identical submissions do not overwrite or
      // create duplicate applications.
      if(error.code!=='ER_DUP_ENTRY')throw error;
    }

    return {received:true};
  }

  async function list(){
    const items=await rows(`
      SELECT id,name,email,phone,services,status,
        created_at_ms,updated_at_ms
      FROM subcontractor_applications
      ORDER BY created_at_ms DESC,id DESC
    `);

    return {
      items:items.map(row=>({
        id:row.id,
        name:row.name,
        email:row.email,
        phone:row.phone,
        services:typeof row.services==='string'
          ?JSON.parse(row.services):row.services,
        status:row.status,
        createdAt:new Date(Number(row.created_at_ms)).toISOString(),
        updatedAt:new Date(Number(row.updated_at_ms)).toISOString()
      }))
    };
  }

  async function updateStatus(body){
    if(
      typeof body.id!=='string'||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(body.id)||
      !statuses.has(body.status)
    ){
      invalid('Choose a valid application and status.');
    }

    const existing=await rows(
      'SELECT id FROM subcontractor_applications WHERE id=?',
      [body.id]
    );

    if(!existing.length){
      invalid('Application not found.',404);
    }

    await rows(`
      UPDATE subcontractor_applications
      SET status=?,updated_at_ms=?
      WHERE id=?
    `,[body.status,Date.now(),body.id]);

    return {updated:true};
  }

  return {submit,list,updateStatus};
}