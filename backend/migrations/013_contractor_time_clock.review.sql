-- Explicit migration: durable, server-timestamped contractor time entries.
-- Snapshots retain readable history when a project is reassigned or archived.
CREATE TABLE IF NOT EXISTS contractor_time_entries (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  contractor_id CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  booking_id BIGINT UNSIGNED NOT NULL,
  task_id VARCHAR(64) NULL,
  subject VARCHAR(150) NOT NULL,
  project_title VARCHAR(200) NOT NULL,
  task_title VARCHAR(150) NULL,
  work_date CHAR(10) CHARACTER SET ascii NOT NULL,
  time_zone VARCHAR(100) NOT NULL,
  status ENUM('running','paused','submitted','approved') NOT NULL,
  elapsed_ms BIGINT UNSIGNED NOT NULL DEFAULT 0,
  started_at_ms BIGINT UNSIGNED NOT NULL,
  running_since_ms BIGINT UNSIGNED NULL,
  stopped_at_ms BIGINT UNSIGNED NULL,
  created_at_ms BIGINT UNSIGNED NOT NULL,
  updated_at_ms BIGINT UNSIGNED NOT NULL,
  approved_at_ms BIGINT UNSIGNED NULL,
  open_contractor_id CHAR(64) CHARACTER SET ascii COLLATE ascii_bin
    GENERATED ALWAYS AS (CASE WHEN status IN ('running','paused') THEN contractor_id ELSE NULL END) STORED,
  UNIQUE KEY one_open_timer_per_contractor (open_contractor_id),
  KEY contractor_history (contractor_id,created_at_ms),
  KEY project_history (booking_id,work_date),
  KEY time_work_date (work_date,status)
) ENGINE=InnoDB;
