import {randomUUID} from 'node:crypto';
import {decodeImage} from './contractor-profile-media.mjs';

const seasons = {
  winter: {title:'Winter Outside. Comfort Inside.', description:'Get help with snow and ice, plan an indoor renovation, or get a head start on spring.', image:'/sales-experiment/winter.webp', featured:['commercial-snow-removal','residential-snow-removal','ice-management','property-maintenance','basement-finishing','kitchen-renovation']},
  spring: {title:'Make room for spring.', description:'Plan outdoor improvements and property care for the season ahead.', image:'/images/garden.webp', featured:['spring-booking','landscaping','hardscaping','property-maintenance']},
  summer: {title:'Build a space worth spending time in.', description:'Plan your landscaping, hardscaping and construction projects.', image:'/images/modern-home.webp', featured:['landscaping','hardscaping','construction','property-maintenance']},
  fall: {title:'Get your property ready for what’s next.', description:'Prepare for winter service or plan your next indoor project.', image:'/images/interior.webp', featured:['property-maintenance','commercial-snow-removal','basement-finishing','interior-painting']},
};
const catalogue = {
  'snow-removal':['Snow removal','snow','Keep your property accessible this winter.'],
  'commercial-snow-removal':['Commercial snow removal','snow','Plan winter access for your business or properties.'],
  'residential-snow-removal':['Residential snow removal','snow','Get help clearing snow around your home.'],
  'ice-management':['Salting and ice management','snow','Ask about treating icy walkways and other high-traffic areas.'],
  'property-maintenance':['Property maintenance','commercial','Plan maintenance across one property or several.'],
  'basement-finishing':['Basement finishing','renovation','Turn the space downstairs into a room you’ll use.'],
  'kitchen-renovation':['Kitchen renovation','renovation','Plan a kitchen around how you live.'],
  'bathroom-renovation':['Bathroom renovation','renovation','Plan a practical bathroom refresh or remodel.'],
  'interior-painting':['Interior painting','renovation','Tell us which rooms you’d like to refresh.'],
  flooring:['Flooring installation','renovation','Explore flooring options for your space.'],
  'drywall-insulation':['Drywall and insulation','renovation','Tell us about the walls or rooms you’re updating.'],
  siding:['Siding repairs','outdoor','Discuss the condition and scope of your siding.'],
  landscaping:['Landscaping','outdoor','Plan the landscape around your home or business.'],
  hardscaping:['Hardscaping','outdoor','Plan patios, walkways, driveways and retaining walls.'],
  construction:['Construction','outdoor','Discuss your plans and project requirements.'],
  'contractor-partnership':['Contractor partnership','partner','Tell us where you work and what your team needs.'],
  'spring-booking':['Spring project planning','outdoor','Tell us what you’d like to build when conditions are suitable.'],
};
const defaults = {
  enabled:false, season:'winter', phone:'', areas:'', banner:'', cta:'Get a Free Estimate',
  seasons, services:Object.fromEntries(Object.entries(catalogue).map(([key,[name,kind,headline]])=>[
    key,{name,kind,headline,description:'Share your location and project details so we can review your request and follow up.',
      availability:'enquiries',image:'',portfolio:'',benefits:'',faq:'',seo:'',cta:'',areas:'',questions:''},
  ])),
};
const stages = ['New','Contacted','Qualified','Site Visit','Quotation Sent','Negotiation','Won','Lost'];
const fail = (status,message) => { throw Object.assign(new Error(message),{status}); };
const parse = value => typeof value === 'string' ? JSON.parse(value) : value;
const clean = (value,max) => typeof value === 'string' ? value.trim().slice(0,max) : '';
const fields = (object,keys,max) => Object.fromEntries(keys.filter(key=>typeof object?.[key]==='string').map(key=>[key,clean(object[key],max)]));
const imageUrl = value => /^(?:\/(?!\/)[\w/.-]+|https:\/\/[^\s<>]+)$/.test(value) ? value : '';

function configuration(body) {
  if (typeof body.enabled !== 'boolean' || !Object.hasOwn(seasons,body.season)) fail(400,'Choose a valid site mode and season.');
  const output = {...defaults,...fields(body,['phone','areas','banner','cta'],250),enabled:body.enabled,season:body.season,services:{},seasons:{}};
  if (output.phone && !/^\+?[\d ().-]{7,25}$/.test(output.phone)) fail(400,'Enter a valid business phone number.');
  for (const [key,original] of Object.entries(seasons)) {
    const saved = body.seasons?.[key];
    output.seasons[key] = {...original,...fields(saved,['title','description','banner','cta'],500),
      image:imageUrl(saved?.image) || original.image,
      video:imageUrl(saved?.video) || '',
      featured:Array.isArray(saved?.featured) ? [...new Set(saved.featured.filter(id=>typeof id==='string'&&Object.hasOwn(catalogue,id)))].slice(0,20) : original.featured};
  }
  for (const [key,original] of Object.entries(defaults.services)) {
    const saved = body.services?.[key];
    output.services[key] = {...original,...fields(saved,['name','headline','description','portfolio','benefits','faq','seo','cta','areas','questions'],1500),
      image:imageUrl(saved?.image) || '',
      availability:['enquiries','available','limited','future','unavailable'].includes(saved?.availability) ? saved.availability : original.availability};
  }
  return output;
}

export function createSalesFunnel(db,notify) {
  const query = async (sql,...args) => (await db.execute(sql,args))[0];
  async function settings() {
    try {
      const [row] = await query('SELECT config FROM sales_funnel_config WHERE id=1');
      return row ? configuration(parse(row.config)) : defaults;
    } catch (error) {
      if (error.code === 'ER_NO_SUCH_TABLE') return defaults;
      throw error;
    }
  }
  async function ensureTables() {
    await query('CREATE TABLE IF NOT EXISTS sales_funnel_config (id TINYINT PRIMARY KEY, config JSON NOT NULL) ENGINE=InnoDB');
    await query(`CREATE TABLE IF NOT EXISTS sales_funnel_leads (
      id CHAR(36) PRIMARY KEY, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, details JSON NOT NULL,
      photo MEDIUMTEXT, photo_type VARCHAR(40), status VARCHAR(25) NOT NULL DEFAULT 'New',
      notes TEXT, follow_up DATE, salesperson VARCHAR(120), value_cents INT, commission_cents INT,
      history JSON, notification VARCHAR(16) NOT NULL, INDEX(created_at)
    ) ENGINE=InnoDB`);
  }
  async function saveSettings(body) {
    const config = configuration({...body,enabled:false});
    await ensureTables();
    await query(`INSERT INTO sales_funnel_config (id,config) VALUES (1,?)
      ON DUPLICATE KEY UPDATE config=JSON_SET(?, '$.enabled', JSON_EXTRACT(config, '$.enabled'))`,
    JSON.stringify(config),JSON.stringify(config));
    return settings();
  }
  async function switchMode(enabled) {
    if (typeof enabled!=='boolean') fail(400,'Choose a valid site mode.');
    await ensureTables();
    await query(`INSERT INTO sales_funnel_config (id,config) VALUES (1,?)
      ON DUPLICATE KEY UPDATE config=JSON_SET(config, '$.enabled', CAST(? AS JSON))`,
    JSON.stringify({...defaults,enabled}),JSON.stringify(enabled));
    return settings();
  }
  async function send(id) {
    if (!notify) return;
    const changed = await query("UPDATE sales_funnel_leads SET notification='sending' WHERE id=? AND notification IN ('pending','failed')",id);
    if (!changed.affectedRows) return;
    const [row] = await query('SELECT details FROM sales_funnel_leads WHERE id=?',id);
    try {
      await notify(id,parse(row.details));
    } catch {
      await query("UPDATE sales_funnel_leads SET notification='failed' WHERE id=?",id);
      return;
    }
    await query("UPDATE sales_funnel_leads SET notification='sent' WHERE id=?",id);
  }
  function checkId(id) {
    if (!/^[a-f0-9-]{36}$/.test(id) || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)) fail(400,'Invalid request reference.');
  }
  async function submit(body) {
    const config = await settings();
    if (!config.enabled) fail(404,'Request form unavailable.');
    const id = clean(body.id,36);
    checkId(id);
    if (clean(body.website,500)) fail(400,'Please try again.');
    const contact = fields(body,['name','email','phone','location','company','service','customer','property','urgency','preferredDate'],200);
    if (!Object.hasOwn(config.services,contact.service??'') || config.services[contact.service].availability === 'unavailable') fail(400,'Choose an available service.');
    const snowCallback = body.form === 'snow-callback' && config.services[contact.service].kind === 'snow';
    const validCustomer = ['homeowner','property-manager','business','general-contractor','subcontractor'].includes(contact.customer);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email??'') || !/^\+?[\d ().-]{7,30}$/.test(contact.phone??'')) fail(400,'Enter a valid phone number and email address.');
    if (snowCallback) {
      contact.urgency = contact.urgency === 'urgent' ? 'urgent' : 'flexible';
      if (!validCustomer) delete contact.customer;
    } else if (!contact.name || !contact.location || !validCustomer ||
      !['home','commercial','multi-property','other'].includes(contact.property)) fail(400,'Enter your service, location and contact details.');
    const details = {...contact,requirements:clean(body.requirements,2000),answers:fields(body.answers,
      ['area','size','frequency','salt','current','scope','budget','materials','spring','properties','contract','territory','volume','extra'],700),
      campaign:fields(body.campaign,['ref','utm_source','utm_medium','utm_campaign','utm_content','landing'],150),season:config.season};
    if (!snowCallback && !details.requirements) fail(400,'Tell us what you need help with.');
    const photo = body.photo ? decodeImage(body.photo) : null;
    const result = await query(`INSERT INTO sales_funnel_leads (id,details,photo,photo_type,notification)
      VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE id=id`,id,JSON.stringify(details),
    photo?.bytes.toString('base64')??null,photo?.mimeType??null,notify?'pending':'unconfigured');
    if (result.affectedRows===1 && notify) void send(id).catch(error=>console.error('Sales funnel notification:',error.code??error.name));
    return {reference:id};
  }
  async function leads() {
    try {
      const rows = await query(`SELECT id,created_at,details,photo IS NOT NULL AS hasPhoto,status,notes,follow_up,
        salesperson,value_cents,commission_cents,history,notification FROM sales_funnel_leads ORDER BY created_at DESC,id DESC LIMIT 500`);
      return rows.map(row=>({...row,details:parse(row.details),history:parse(row.history)??[]}));
    } catch(error) {
      if (error.code==='ER_NO_SUCH_TABLE') return [];
      throw error;
    }
  }
  async function update(id,body) {
    checkId(id);
    if (body.action==='retry') { await send(id); return {saved:true}; }
    if (!stages.includes(body.status)) fail(400,'Choose a lead stage.');
    const follow = clean(body.followUp,10);
    if (follow && (!/^\d{4}-\d{2}-\d{2}$/.test(follow)||!Number.isFinite(Date.parse(follow))||new Date(follow).toISOString().slice(0,10)!==follow)) fail(400,'Choose a valid follow-up date.');
    const amounts = [body.value,body.commission].map(value=>{
      if (value==='' || value==null) return null;
      if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(String(value))) fail(400,'Use a valid amount in CAD.');
      return Math.round(Number(value)*100);
    });
    const event = JSON.stringify({at:new Date().toISOString(),status:body.status,note:clean(body.notes,3500)});
    const result = await query(`UPDATE sales_funnel_leads SET status=?,notes=?,follow_up=?,salesperson=?,value_cents=?,commission_cents=?,
      history=JSON_ARRAY_APPEND(COALESCE(history,JSON_ARRAY()),'$',CAST(? AS JSON)) WHERE id=?`,
    body.status,clean(body.notes,3500),follow||null,clean(body.salesperson,120),...amounts,event,id);
    if (!result.affectedRows) fail(404,'Lead unavailable.');
    return {saved:true};
  }
  async function photo(id) {
    checkId(id);
    const [row] = await query('SELECT photo,photo_type AS type FROM sales_funnel_leads WHERE id=?',id);
    if (!row?.photo) fail(404,'Photo unavailable.');
    return row;
  }
  return {settings,saveSettings,switchMode,submit,leads,update,photo};
}
