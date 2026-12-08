-- Shared admin account notification history. No existing tables are modified.
CREATE TABLE IF NOT EXISTS admin_notifications (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  dedupe_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  entity_type VARCHAR(20) NOT NULL,
  target_id VARCHAR(64) NOT NULL,
  section VARCHAR(32) NOT NULL,
  title VARCHAR(180) NOT NULL,
  message VARCHAR(300) NOT NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  read_at TIMESTAMP(6) NULL DEFAULT NULL,
  UNIQUE KEY uq_admin_notification_event (dedupe_key),
  KEY idx_admin_notification_unread (read_at,id),
  KEY idx_admin_notification_target (entity_type,target_id)
) ENGINE=InnoDB;
INSERT IGNORE INTO schema_migrations (version) VALUES ('006_admin_notifications');
