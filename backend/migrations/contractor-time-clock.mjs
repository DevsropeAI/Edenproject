import {readFile} from 'node:fs/promises';
const version='013_contractor_time_clock';
export async function timeClockReady(db){
  const [tables]=await db.execute("SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='schema_migrations'");
  if(!tables.length)return false;
  const [rows]=await db.execute('SELECT version FROM schema_migrations WHERE version=?',[version]);
  return rows.length===1;
}
export async function runTimeClockMigration(db,{connection}={}){
  const c=connection||await db.getConnection();let locked=false;
  try{
    if(!connection){const [[lock]]=await c.query("SELECT GET_LOCK(CONCAT(DATABASE(), ':eden-migrations'),20) AS acquired");
    if(Number(lock.acquired)!==1)throw Error('Could not acquire migration lock.');locked=true;}
    const sql=await readFile(new URL('./013_contractor_time_clock.review.sql',import.meta.url),'utf8');
    await c.query(sql.slice(sql.indexOf('CREATE TABLE')));
    const [columns]=await c.query('SHOW COLUMNS FROM contractor_time_entries');
    for(const field of ['open_contractor_id','contractor_id','booking_id','elapsed_ms','running_since_ms','created_at_ms','approved_at_ms'])if(!columns.some(c=>c.Field===field))throw Error('Incomplete time-clock schema: '+field);
    const [keys]=await c.query('SHOW INDEX FROM contractor_time_entries');
    if(!keys.some(k=>k.Key_name==='one_open_timer_per_contractor'&&Number(k.Non_unique)===0))throw Error('Missing single-open-timer constraint.');
    await c.execute('INSERT IGNORE INTO schema_migrations (version) VALUES (?)',[version]);
    return {version,status:'ready'};
  }finally{try{if(locked)await c.query("SELECT RELEASE_LOCK(CONCAT(DATABASE(), ':eden-migrations'))");}finally{if(!connection)c.release();}}
}
