export const version='030_contractor_resources';

export async function runContractorResourcesMigration(_db,{connection:c}={}){
  if(!c)throw Error('Run through the backup-protected startup migration runner.');

  await c.query(`
    CREATE TABLE IF NOT EXISTS contractor_resources (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT,
      kind ENUM('library','training') NOT NULL,
      title VARCHAR(180) NOT NULL,
      category VARCHAR(120) NOT NULL DEFAULT '',
      description TEXT NOT NULL,
      image_url VARCHAR(500) NOT NULL,
      link_url VARCHAR(1000) NOT NULL DEFAULT '',
      active TINYINT(1) NOT NULL DEFAULT 0,
      sort_order INT NOT NULL DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY(id),
      INDEX resource_visibility(kind,active,sort_order,id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await c.execute(
    'INSERT INTO schema_migrations (version) VALUES (?)',
    [version]
  );
}