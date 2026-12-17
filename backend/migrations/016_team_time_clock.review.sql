CREATE TABLE IF NOT EXISTS team_time_entries (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  user_id CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  project_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  task_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  subject VARCHAR(150) NOT NULL,
  project_title VARCHAR(200) NOT NULL,
  task_title VARCHAR(200) NULL,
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
  open_user_id CHAR(64) CHARACTER SET ascii COLLATE ascii_bin
    GENERATED ALWAYS AS (
      CASE WHEN status IN ('running','paused')
        THEN user_id ELSE NULL END
    ) STORED,
  UNIQUE KEY one_open_team_timer (open_user_id),
  KEY team_time_user_history (user_id,created_at_ms),
  KEY team_time_project_history (project_id,work_date),
  KEY team_time_status (work_date,status)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4;