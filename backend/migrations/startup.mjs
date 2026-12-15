import {acquireMaintenanceLock,releaseMaintenanceLock} from '../database-backups.mjs';
import {runTimeClockMigration} from './contractor-time-clock.mjs';
import {runEmailCampaignsMigration} from './email-campaigns.mjs';

// Explicitly reviewed, additive migrations only. Never scan/run arbitrary SQL files.
export const startupMigrations=[
  {version:'013_contractor_time_clock',run:runTimeClockMigration},
  {version:'014_email_campaigns',run:runEmailCampaignsMigration},
];
export async function runStartupMigrations(db,backups,{migrations=startupMigrations,log=console.log}={}){
  const c=await acquireMaintenanceLock(db,120);
  try{
    const [registry]=await c.query("SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='schema_migrations'");
    if(!registry.length)throw Error('Existing schema_migrations registry is required. Initialize a new database separately.');
    const [versions]=await c.query('SELECT version FROM schema_migrations');
    const applied=new Set(versions.map(r=>r.version));
    const pending=migrations.filter(m=>!applied.has(m.version));
    if(!pending.length){log('[Migrations] Reviewed startup migrations are up to date.');return {applied:[]};}
    const backup=await backups.snapshot(c);
    log('[Migrations] SQL backup completed: '+backup.id);
    const completed=[];
    for(const m of pending){
      await m.run(db,{connection:c});completed.push(m.version);log('[Migrations] Applied '+m.version);
    }
    return {applied:completed,backupId:backup.id};
  }finally{await releaseMaintenanceLock(c);}
}
