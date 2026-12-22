export const version='024_service_icons';
export async function runServiceIconsMigration(_db,{connection:c}={}){
  if(!c)throw Error('Run through the backup-protected startup migration runner.');
  const [columns]=await c.query("SHOW COLUMNS FROM services LIKE 'icon_key'");
  if(!columns.length)await c.query("ALTER TABLE services ADD COLUMN icon_key VARCHAR(24) NOT NULL DEFAULT ''");
  await c.execute('INSERT INTO schema_migrations (version) VALUES (?)',[version]);
}
