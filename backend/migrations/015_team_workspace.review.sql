CREATE TABLE IF NOT EXISTS team_members (
  user_id CHAR(64) PRIMARY KEY,
  job_title VARCHAR(100) NOT NULL,
  department VARCHAR(100) NOT NULL DEFAULT '',
  share_email BOOLEAN NOT NULL DEFAULT FALSE,
  created_at_ms BIGINT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS team_projects (
  id CHAR(36) PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  description TEXT NOT NULL,
  linked_booking_id INT NULL,
  time_zone VARCHAR(100) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  version INT NOT NULL DEFAULT 1,
  created_at_ms BIGINT NOT NULL,
  updated_at_ms BIGINT NOT NULL,
  FOREIGN KEY (linked_booking_id) REFERENCES bookings(id) ON DELETE SET NULL,
  INDEX team_project_status (status)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS team_project_members (
  project_id CHAR(36) NOT NULL,
  user_id CHAR(64) NOT NULL,
  PRIMARY KEY (project_id,user_id),
  FOREIGN KEY (project_id) REFERENCES team_projects(id) ON DELETE RESTRICT,
  FOREIGN KEY (user_id) REFERENCES team_members(user_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS team_tasks (
  id CHAR(36) PRIMARY KEY,
  project_id CHAR(36) NOT NULL,
  assignee_id CHAR(64) NULL,
  title VARCHAR(200) NOT NULL,
  instructions TEXT NOT NULL,
  phase VARCHAR(100) NOT NULL DEFAULT '',
  work_date DATE NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'scheduled',
  version INT NOT NULL DEFAULT 1,
  assignment_version INT NOT NULL DEFAULT 1,
  created_at_ms BIGINT NOT NULL,
  updated_at_ms BIGINT NOT NULL,
  completed_at_ms BIGINT NULL,
  FOREIGN KEY (project_id) REFERENCES team_projects(id) ON DELETE RESTRICT,
  FOREIGN KEY (assignee_id) REFERENCES team_members(user_id) ON DELETE RESTRICT,
  INDEX team_task_assignee (assignee_id,status,work_date),
  INDEX team_task_project (project_id,work_date)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS team_task_mail (
  id CHAR(36) PRIMARY KEY,
  event_key VARCHAR(191) NOT NULL UNIQUE,
  task_id CHAR(36) NOT NULL,
  recipient_id CHAR(64) NOT NULL,
  assignment_version INT NOT NULL,
  event_type VARCHAR(20) NOT NULL,
  delivery_status VARCHAR(20) NOT NULL DEFAULT 'pending',
  attempts INT NOT NULL DEFAULT 0,
  next_attempt_at_ms BIGINT NOT NULL,
  created_at_ms BIGINT NOT NULL,
  sent_at_ms BIGINT NULL,
  read_at_ms BIGINT NULL,
  FOREIGN KEY (task_id) REFERENCES team_tasks(id) ON DELETE RESTRICT,
  FOREIGN KEY (recipient_id) REFERENCES team_members(user_id) ON DELETE RESTRICT,
  INDEX team_mail_due (delivery_status,next_attempt_at_ms),
  INDEX team_mail_recipient (recipient_id,created_at_ms)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS team_board_shares (
  id CHAR(36) PRIMARY KEY,
  label VARCHAR(150) NOT NULL,
  token_hash CHAR(64) NOT NULL UNIQUE,
  project_ids JSON NOT NULL,
  allow_email BOOLEAN NOT NULL DEFAULT FALSE,
  created_at_ms BIGINT NOT NULL,
  expires_at_ms BIGINT NOT NULL,
  revoked_at_ms BIGINT NULL
) ENGINE=InnoDB;