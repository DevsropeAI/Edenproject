export const version='035_contractor_cover_mode';

export async function runContractorCoverModeMigration(_db,{connection:c}={}){
  if(!c)throw Error('Run through the backup-protected startup migration runner.');
  const [columns]=await c.query(
    "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='contractor_showcase_profiles' AND COLUMN_NAME='cover_mode'"
  );
  if(!columns.length){
    await c.query(
      "ALTER TABLE contractor_showcase_profiles ADD COLUMN cover_mode VARCHAR(10) NOT NULL DEFAULT 'slider'"
    );
  }
  await c.execute('INSERT INTO schema_migrations (version) VALUES (?)',[version]);
}
