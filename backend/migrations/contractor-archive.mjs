export const version='019_contractor_archive';

export async function runContractorArchiveMigration(_db,{connection}={}){
  if(!connection)throw Error('Run through the backup-protected startup migration runner.');
  const [columns]=await connection.query("SHOW COLUMNS FROM users LIKE 'contractor_archived_at'");
  if(!columns.length){
    await connection.query('ALTER TABLE users ADD COLUMN contractor_archived_at DATETIME(6) NULL DEFAULT NULL');
  }
  await connection.execute('INSERT INTO schema_migrations (version) VALUES (?)',[version]);
}
