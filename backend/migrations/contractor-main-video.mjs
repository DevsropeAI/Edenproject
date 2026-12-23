export const version='029_contractor_main_video';

export async function runContractorMainVideoMigration(_db,{connection:c}={}){
  if(!c)throw Error('Run through the backup-protected startup migration runner.');

  const [columns]=await c.query(`
    SELECT COLUMN_NAME
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA=DATABASE()
    AND TABLE_NAME='contractor_showcase_profiles'
    AND COLUMN_NAME='main_video_id'
  `);

  if(!columns.length){
    await c.query(`
      ALTER TABLE contractor_showcase_profiles
      ADD COLUMN main_video_id CHAR(36)
      CHARACTER SET ascii COLLATE ascii_bin NULL DEFAULT NULL
    `);
  }

  await c.execute(
    'INSERT INTO schema_migrations (version) VALUES (?)',
    [version]
  );
}