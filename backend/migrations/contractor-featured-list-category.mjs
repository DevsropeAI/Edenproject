export const version='034_contractor_featured_list_category';

export async function runContractorFeaturedListCategoryMigration(_db,{connection:c}={}){
  if(!c)throw Error('Run through the backup-protected startup migration runner.');
  await c.query(`CREATE TABLE IF NOT EXISTS contractor_featured_list_category (
    contractor_id CHAR(64) NOT NULL PRIMARY KEY,
    category_id CHAR(36) NOT NULL
  ) ENGINE=InnoDB`);
  await c.execute('INSERT INTO schema_migrations (version) VALUES (?)',[version]);
}