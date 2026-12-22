export const version='026_contractor_list_categories';

export async function runContractorListCategoriesMigration(_db,{connection:c}={}){
  if(!c)throw Error('Run through the backup-protected startup migration runner.');
  await c.query(`CREATE TABLE IF NOT EXISTS contractor_list_categories (
    id CHAR(36) PRIMARY KEY,
    contractor_id CHAR(64) NOT NULL,
    name VARCHAR(120) NOT NULL,
    project_ids JSON NOT NULL,
    featured_keys JSON NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX list_category_owner (contractor_id,created_at)
  ) ENGINE=InnoDB`);
  await c.execute('INSERT INTO schema_migrations (version) VALUES (?)',[version]);
}
