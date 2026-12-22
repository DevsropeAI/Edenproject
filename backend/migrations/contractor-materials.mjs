export const version='023_contractor_materials_and_project_videos';

export async function runContractorMaterialsMigration(_db,{connection:c}={}){
  if(!c)throw Error('Run through the backup-protected startup migration runner.');
  const [projects]=await c.query("SHOW TABLES LIKE 'contractor_showcase_projects'");
  if(projects.length){
    const [columns]=await c.query("SHOW COLUMNS FROM contractor_showcase_projects LIKE 'youtube_ids'");
    if(!columns.length)await c.query('ALTER TABLE contractor_showcase_projects ADD COLUMN youtube_ids JSON NULL');
  }
  await c.query(`CREATE TABLE IF NOT EXISTS contractor_materials (
    id CHAR(36) PRIMARY KEY, contractor_id CHAR(64) NOT NULL,
    name VARCHAR(160) NOT NULL, brand VARCHAR(120) NOT NULL, category VARCHAR(120) NOT NULL,
    description VARCHAR(2000) NOT NULL, unit VARCHAR(60) NOT NULL, price_cents INT UNSIGNED NOT NULL,
    image_url VARCHAR(160) NOT NULL DEFAULT '', published BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX material_owner (contractor_id, published)
  ) ENGINE=InnoDB`);
  await c.query(`CREATE TABLE IF NOT EXISTS contractor_material_orders (
    id CHAR(36) PRIMARY KEY, contractor_id CHAR(64) NOT NULL, material_id CHAR(36) NOT NULL,
    item_name VARCHAR(160) NOT NULL, brand VARCHAR(120) NOT NULL, unit VARCHAR(60) NOT NULL,
    unit_price_cents INT UNSIGNED NOT NULL, quantity INT UNSIGNED NOT NULL,
    customer_name VARCHAR(120) NOT NULL, email VARCHAR(200) NOT NULL, phone VARCHAR(35) NOT NULL,
    destination VARCHAR(240) NOT NULL, notes VARCHAR(1000) NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'New', created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX material_order_owner (contractor_id, created_at)
  ) ENGINE=InnoDB`);
  await c.execute('INSERT INTO schema_migrations (version) VALUES (?)',[version]);
}
