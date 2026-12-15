import {readFile} from 'node:fs/promises';
const version='014_email_campaigns';
export async function emailCampaignsReady(db){
  const [tables]=await db.execute("SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='schema_migrations'");
  if(!tables.length)return false;
  const [rows]=await db.execute('SELECT version FROM schema_migrations WHERE version=?',[version]);
  return rows.length===1;
}
export async function runEmailCampaignsMigration(db,{connection}={}){
  const c=connection||await db.getConnection();let locked=false;
  try{
    if(!connection){const [[lock]]=await c.query("SELECT GET_LOCK(CONCAT(DATABASE(), ':eden-migrations'),20) AS acquired");
    if(Number(lock.acquired)!==1)throw Error('Could not acquire migration lock.');locked=true;}
    const sql=await readFile(new URL('./014_email_campaigns.review.sql',import.meta.url),'utf8');
    for(const statement of sql.split(';').map(s=>s.replace(/^\s*--.*$/gm,'').trim()).filter(Boolean))await c.query(statement);
    const required={
      email_contacts:['id','email','name','company','source','status','unsubscribe_token','consent_at_ms','created_at_ms','updated_at_ms'],
      email_templates:['id','name','subject','body','created_at_ms','updated_at_ms'],
      email_campaigns:['id','name','subject','body','interval_seconds','status','next_send_at_ms','last_error','created_at_ms','updated_at_ms'],
      email_campaign_recipients:['id','campaign_id','contact_id','email','name','company','status','attempts','next_attempt_at_ms','started_at_ms','sent_at_ms','last_error','created_at_ms','rate_counted_at_ms'],
      email_campaign_settings:['id','business_name','postal_address','reply_to','daily_limit','next_send_at_ms','halted','last_error','updated_at_ms'],
    };
    for(const [table,fields] of Object.entries(required)){
      const [columns]=await c.query('SHOW COLUMNS FROM '+table);
      for(const field of fields)if(!columns.some(c=>c.Field===field))throw Error('Incomplete email schema: '+table+'.'+field);
    }
    for(const [table,key] of [['email_contacts','email_contact_address'],['email_campaign_recipients','email_campaign_contact']]){
      const [keys]=await c.query('SHOW INDEX FROM '+table);
      if(!keys.some(k=>k.Key_name===key&&Number(k.Non_unique)===0))throw Error('Missing email deduplication key: '+key);
    }
    await c.execute('INSERT IGNORE INTO schema_migrations (version) VALUES (?)',[version]);
    return {version,status:'ready'};
  }finally{try{if(locked)await c.query("SELECT RELEASE_LOCK(CONCAT(DATABASE(), ':eden-migrations'))");}finally{if(!connection)c.release();}}
}
