export const version='025_contractor_project_drive';

export async function runContractorProjectDriveMigration(_db,{connection:c}={}){
  if(!c)throw Error('Run through the backup-protected startup migration runner.');
  const [columns]=await c.query("SHOW COLUMNS FROM contractor_showcase_projects LIKE 'drive_video_urls'");
  if(!columns.length)await c.query('ALTER TABLE contractor_showcase_projects ADD COLUMN drive_video_urls JSON NULL');
  await c.execute('INSERT INTO schema_migrations (version) VALUES (?)',[version]);
}
