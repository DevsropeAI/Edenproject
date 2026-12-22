export const version='027_contractor_profile_slug_history';

export async function runContractorProfileSlugHistoryMigration(_db,{connection:c}={}){
  if(!c)throw Error('Run through the backup-protected startup migration runner.');
  await c.query(`CREATE TABLE IF NOT EXISTS contractor_profile_slugs (
    slug VARCHAR(160) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
    contractor_id CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL
  ) ENGINE=InnoDB`);
  await c.query(`INSERT IGNORE INTO contractor_profile_slugs (slug,contractor_id)
    SELECT slug,contractor_id FROM contractor_public_profiles`);
  await c.execute('INSERT INTO schema_migrations (version) VALUES (?)',[version]);
}
