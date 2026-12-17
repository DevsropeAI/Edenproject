CREATE TABLE IF NOT EXISTS subcontractor_applications (
  id CHAR(36) PRIMARY KEY,
  request_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(254) NOT NULL,
  phone VARCHAR(35) NULL,
  services JSON NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'new',
  created_at_ms BIGINT NOT NULL,
  updated_at_ms BIGINT NOT NULL,
  INDEX application_status_date (status,created_at_ms)
) ENGINE=InnoDB;