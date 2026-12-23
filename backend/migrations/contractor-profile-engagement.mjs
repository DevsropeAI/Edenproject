export const version='028_contractor_profile_engagement';

export async function runContractorProfileEngagementMigration(_db,{connection:c}={}){
  if(!c)throw Error('Run through the backup-protected startup migration runner.');

  await c.query(`
    CREATE TABLE IF NOT EXISTS contractor_profile_messages (
      contractor_id CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
      id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
      sender_name VARCHAR(120) NOT NULL,
      sender_email VARCHAR(254) NOT NULL,
      sender_phone VARCHAR(35) NOT NULL DEFAULT '',
      message TEXT NOT NULL,
      is_read BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      PRIMARY KEY (contractor_id,id),
      KEY profile_messages_inbox (contractor_id,is_read,created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await c.query(`
    CREATE TABLE IF NOT EXISTS contractor_profile_review_submissions (
      contractor_id CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
      id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
      reviewer_name VARCHAR(120) NOT NULL,
      reviewer_email VARCHAR(254) NOT NULL,
      rating TINYINT UNSIGNED NOT NULL,
      message TEXT NOT NULL,
      completion_date DATE NULL,
      moderation_status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
      created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      moderated_at TIMESTAMP(6) NULL DEFAULT NULL,
      PRIMARY KEY (contractor_id,id),
      KEY profile_review_moderation (contractor_id,moderation_status,created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await c.execute('INSERT INTO schema_migrations (version) VALUES (?)',[version]);
}