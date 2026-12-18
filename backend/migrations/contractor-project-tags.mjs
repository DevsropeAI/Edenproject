export const version = '021_contractor_project_tags';

export async function runContractorProjectTagsMigration(_db, {connection} = {}) {
  if (!connection) throw Error('Run through the backup-protected startup migration runner.');
  const [columns] = await connection.query("SHOW COLUMNS FROM contractor_showcase_projects LIKE 'tags'");
  if (!columns.length) {
    await connection.query('ALTER TABLE contractor_showcase_projects ADD COLUMN tags JSON NULL');
  }
  await connection.execute('INSERT INTO schema_migrations (version) VALUES (?)', [version]);
}
