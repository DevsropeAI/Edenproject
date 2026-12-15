-- Additive email module: existing account/booking tables are not modified.
CREATE TABLE IF NOT EXISTS email_contacts (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  email VARCHAR(254) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  name VARCHAR(160) NOT NULL DEFAULT '',
  company VARCHAR(160) NOT NULL DEFAULT '',
  source VARCHAR(240) NOT NULL DEFAULT '',
  status ENUM('active','unsubscribed','bounced') NOT NULL DEFAULT 'active',
  unsubscribe_token CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  consent_at_ms BIGINT UNSIGNED NOT NULL,
  created_at_ms BIGINT UNSIGNED NOT NULL,
  updated_at_ms BIGINT UNSIGNED NOT NULL,
  UNIQUE KEY email_contact_address (email),
  UNIQUE KEY email_unsubscribe_token (unsubscribe_token),
  KEY email_contact_status (status,created_at_ms)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS email_templates (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  subject VARCHAR(200) NOT NULL,
  body MEDIUMTEXT NOT NULL,
  created_at_ms BIGINT UNSIGNED NOT NULL,
  updated_at_ms BIGINT UNSIGNED NOT NULL
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS email_campaigns (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  subject VARCHAR(200) NOT NULL,
  body MEDIUMTEXT NOT NULL,
  interval_seconds INT UNSIGNED NOT NULL,
  status ENUM('draft','running','paused','cancelled','completed') NOT NULL DEFAULT 'draft',
  next_send_at_ms BIGINT UNSIGNED NOT NULL DEFAULT 0,
  last_error VARCHAR(500) NULL,
  created_at_ms BIGINT UNSIGNED NOT NULL,
  updated_at_ms BIGINT UNSIGNED NOT NULL,
  KEY email_campaign_due (status,next_send_at_ms)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS email_campaign_recipients (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  campaign_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  contact_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  email VARCHAR(254) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  name VARCHAR(160) NOT NULL DEFAULT '',
  company VARCHAR(160) NOT NULL DEFAULT '',
  status ENUM('pending','sending','sent','failed','unknown','skipped') NOT NULL DEFAULT 'pending',
  attempts INT UNSIGNED NOT NULL DEFAULT 0,
  next_attempt_at_ms BIGINT UNSIGNED NOT NULL DEFAULT 0,
  started_at_ms BIGINT UNSIGNED NULL,
  sent_at_ms BIGINT UNSIGNED NULL,
  last_error VARCHAR(500) NULL,
  created_at_ms BIGINT UNSIGNED NOT NULL,
  rate_counted_at_ms BIGINT UNSIGNED GENERATED ALWAYS AS (COALESCE(sent_at_ms,started_at_ms)) STORED,
  UNIQUE KEY email_campaign_contact (campaign_id,contact_id),
  KEY email_recipient_due (campaign_id,status,next_attempt_at_ms),
  KEY email_recipient_rate (status,rate_counted_at_ms),
  CONSTRAINT email_recipient_campaign FOREIGN KEY (campaign_id) REFERENCES email_campaigns(id) ON DELETE RESTRICT,
  CONSTRAINT email_recipient_contact FOREIGN KEY (contact_id) REFERENCES email_contacts(id) ON DELETE RESTRICT
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS email_campaign_settings (
  id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  business_name VARCHAR(160) NOT NULL DEFAULT 'Quality Copilot',
  postal_address VARCHAR(500) NOT NULL DEFAULT '',
  reply_to VARCHAR(254) NOT NULL DEFAULT 'info@qualitycopilot.ca',
  daily_limit INT UNSIGNED NOT NULL DEFAULT 200,
  next_send_at_ms BIGINT UNSIGNED NOT NULL DEFAULT 0,
  halted BOOLEAN NOT NULL DEFAULT FALSE,
  last_error VARCHAR(500) NULL,
  updated_at_ms BIGINT UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB;
INSERT IGNORE INTO email_campaign_settings (id) VALUES (1);
