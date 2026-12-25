export const version='032_contractor_review_interactions';

export async function runContractorReviewInteractionsMigration(
  _db,{connection:c}={}
){
  if(!c){
    throw Error('Run through the backup-protected startup migration runner.');
  }

  await c.query(`
    CREATE TABLE IF NOT EXISTS contractor_review_likes (
      contractor_id CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
      review_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
      user_id CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
      created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      PRIMARY KEY (contractor_id,review_id,user_id),
      KEY review_likes_user (user_id),
      CONSTRAINT review_likes_review_fk
        FOREIGN KEY (contractor_id,review_id)
        REFERENCES contractor_profile_reviews(contractor_id,id)
        ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await c.query(`
    CREATE TABLE IF NOT EXISTS contractor_review_photos (
      contractor_id CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
      review_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
      id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
      mime_type VARCHAR(32) NOT NULL,
      image_data MEDIUMBLOB NOT NULL,
      sort_order TINYINT UNSIGNED NOT NULL DEFAULT 0,
      created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      PRIMARY KEY (contractor_id,review_id,id),
      CONSTRAINT review_photos_submission_fk
        FOREIGN KEY (contractor_id,review_id)
        REFERENCES contractor_profile_review_submissions(contractor_id,id)
        ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await c.execute(
    'INSERT INTO schema_migrations (version) VALUES (?)',
    [version]
  );
}