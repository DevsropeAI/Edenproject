export const version='020_contractor_profile_reviews';

export async function runContractorProfileReviewsMigration(_db,{connection}={}){
  if(!connection)throw Error('Run through the backup-protected startup migration runner.');
  await connection.query(`
    CREATE TABLE IF NOT EXISTS contractor_profile_reviews (
      contractor_id CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
      id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
      reviewer_name VARCHAR(120) NOT NULL,
      rating TINYINT UNSIGNED NULL,
      message TEXT NOT NULL,
      business_reply TEXT NOT NULL,
      published BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      PRIMARY KEY (contractor_id,id),
      KEY profile_reviews_visibility (contractor_id,published,created_at,id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  await connection.execute('INSERT INTO schema_migrations (version) VALUES (?)',[version]);
}
