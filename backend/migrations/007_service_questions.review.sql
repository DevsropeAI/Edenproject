-- Additive only. No existing service or booking rows are changed.
-- service_id uses an explicit ASCII key to avoid cross-table collation changes;
-- service existence is validated by the API. No new foreign key is introduced.
CREATE TABLE IF NOT EXISTS service_questionnaires (
  service_id VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  version INT UNSIGNED NOT NULL DEFAULT 1,
  questions JSON NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;
-- The versioned runner records 007_service_questions only after verification.
