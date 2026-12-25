export const version='033_contractor_review_photos';

export async function runContractorReviewPhotosMigration(db){
  await db.query(`
    CREATE TABLE IF NOT EXISTS contractor_review_photos (
      contractor_id CHAR(64)
        CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
      review_id CHAR(36)
        CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
      position TINYINT UNSIGNED NOT NULL,
      mime_type VARCHAR(32) NOT NULL,
      image_bytes MEDIUMBLOB NOT NULL,
      created_at TIMESTAMP(6)
        NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      PRIMARY KEY(contractor_id,review_id,position),
      CONSTRAINT fk_qc_review_photo_submission
        FOREIGN KEY(contractor_id,review_id)
        REFERENCES contractor_profile_review_submissions
          (contractor_id,id)
        ON DELETE CASCADE
    ) ENGINE=InnoDB
  `);
}