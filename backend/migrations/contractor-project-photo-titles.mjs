export const version = '022_contractor_project_photo_titles';

export async function runContractorProjectPhotoTitlesMigration(_db, {connection} = {}) {
  if (!connection) throw Error('Run through the backup-protected startup migration runner.');
  const [columns] = await connection.query("SHOW COLUMNS FROM contractor_showcase_media LIKE 'photo_title'");
  if (!columns.length) {
    await connection.query("ALTER TABLE contractor_showcase_media ADD COLUMN photo_title VARCHAR(160) NOT NULL DEFAULT ''");
  }
  await connection.execute('INSERT INTO schema_migrations (version) VALUES (?)', [version]);
}
