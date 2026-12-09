-- Additive: existing accounts, services and bookings are unchanged.
CREATE TABLE IF NOT EXISTS home_content (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  kind VARCHAR(8) NOT NULL,
  title VARCHAR(180) NOT NULL,
  caption VARCHAR(500) NOT NULL DEFAULT '',
  cover_url VARCHAR(500) NOT NULL DEFAULT '',
  media JSON NOT NULL,
  body JSON NOT NULL,
  active BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_home_publication (active,sort_order,id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS home_saved_content (
  user_id CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  content_id INT UNSIGNED NOT NULL,
  media_id VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'article',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id,content_id,media_id)
) ENGINE=InnoDB;
-- API validates content existence and scopes saves to the authenticated customer.
-- No foreign-key or existing-column changes; no account collation changes.
-- The runner records 008_home_content after verification.
