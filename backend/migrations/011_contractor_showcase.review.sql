-- REVIEW ONLY.
-- Do not execute without explicit approval and a verified backup.
-- Requires migration 010.
-- Additive tables only. Existing registration, portfolio, agreements,
-- users, services, bookings and payments tables remain unchanged.
--
-- Houzz-style contractor showcase edited from the admin
-- Add/Edit Subcontractor page. Every row is keyed by the contractor
-- (users.id). Child tables cascade from contractor_showcase_profiles,
-- mirroring the migration 010 convention (no foreign key to users,
-- so existing account collations stay untouched; the API validates
-- the contractor reference).
--
-- Counts shown to admins (totals, ideabook image counts) are calculated at read time and are not stored.
-- The business logo stays in account_images (kind='profile').
-- Media files are stored outside the database.

CREATE TABLE IF NOT EXISTS contractor_showcase_profiles (
  contractor_id CHAR(64)
    CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  business_name VARCHAR(160) NOT NULL,
  business_category VARCHAR(120) NOT NULL DEFAULT '',
  about TEXT NOT NULL,
  phone VARCHAR(35) NOT NULL DEFAULT '',
  website_url VARCHAR(500) NOT NULL DEFAULT '',
  business_address VARCHAR(500) NOT NULL DEFAULT '',
  facebook_url VARCHAR(500) NOT NULL DEFAULT '',
  instagram_url VARCHAR(500) NOT NULL DEFAULT '',
  x_url VARCHAR(500) NOT NULL DEFAULT '',
  other_social_links JSON NOT NULL,
  version INT UNSIGNED NOT NULL DEFAULT 1,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
    ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (contractor_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS contractor_showcase_services (
  id CHAR(36)
    CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  contractor_id CHAR(64)
    CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  name VARCHAR(160) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  KEY idx_showcase_service_order (contractor_id,sort_order),
  FOREIGN KEY (contractor_id)
    REFERENCES contractor_showcase_profiles(contractor_id)
    ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS contractor_showcase_areas (
  id CHAR(36)
    CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  contractor_id CHAR(64)
    CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  name VARCHAR(160) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  KEY idx_showcase_area_order (contractor_id,sort_order),
  FOREIGN KEY (contractor_id)
    REFERENCES contractor_showcase_profiles(contractor_id)
    ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS contractor_showcase_projects (
  id CHAR(36)
    CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  contractor_id CHAR(64)
    CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  name VARCHAR(180) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
    ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  KEY idx_showcase_project_order (contractor_id,sort_order),
  FOREIGN KEY (contractor_id)
    REFERENCES contractor_showcase_profiles(contractor_id)
    ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS contractor_showcase_videos (
  id CHAR(36)
    CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  contractor_id CHAR(64)
    CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  title VARCHAR(180) NOT NULL,
  video_url VARCHAR(500) NOT NULL DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  KEY idx_showcase_video_order (contractor_id,sort_order),
  FOREIGN KEY (contractor_id)
    REFERENCES contractor_showcase_profiles(contractor_id)
    ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS contractor_showcase_credentials (
  id CHAR(36)
    CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  contractor_id CHAR(64)
    CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  name VARCHAR(180) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  KEY idx_showcase_credential_order (contractor_id,sort_order),
  FOREIGN KEY (contractor_id)
    REFERENCES contractor_showcase_profiles(contractor_id)
    ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS contractor_showcase_ideabooks (
  id CHAR(36)
    CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  contractor_id CHAR(64)
    CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  name VARCHAR(180) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  KEY idx_showcase_ideabook_order (contractor_id,sort_order),
  FOREIGN KEY (contractor_id)
    REFERENCES contractor_showcase_profiles(contractor_id)
    ON DELETE CASCADE
) ENGINE=InnoDB;

-- One table for every showcase file. owner_type says which field
-- the file belongs to; owner_id is the project, video, credential
-- or ideabook id (NULL for profile cover photos). The API
-- validates owner_id against the matching owner table and removes
-- media together with its owner.
CREATE TABLE IF NOT EXISTS contractor_showcase_media (
  id CHAR(36)
    CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  contractor_id CHAR(64)
    CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  owner_type ENUM(
    'cover_photo',
    'project_cover','project_image','project_video',
    'video_file','video_thumbnail',
    'credential_badge',
    'ideabook_cover','ideabook_image'
  ) NOT NULL,
  owner_id CHAR(36)
    CHARACTER SET ascii COLLATE ascii_bin NULL,
  media_type ENUM('image','video') NOT NULL,
  storage_key VARCHAR(80)
    CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  size_bytes BIGINT UNSIGNED NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_showcase_storage_key (storage_key),
  KEY idx_showcase_media_owner
    (contractor_id,owner_type,owner_id,sort_order),
  FOREIGN KEY (contractor_id)
    REFERENCES contractor_showcase_profiles(contractor_id)
    ON DELETE CASCADE
) ENGINE=InnoDB;

-- Source for "Total Followers". follower_id is a users.id.
CREATE TABLE IF NOT EXISTS contractor_showcase_followers (
  contractor_id CHAR(64)
    CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  follower_id CHAR(64)
    CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (contractor_id,follower_id),
  KEY idx_showcase_follower (follower_id),
  FOREIGN KEY (contractor_id)
    REFERENCES contractor_showcase_profiles(contractor_id)
    ON DELETE CASCADE
) ENGINE=InnoDB;

-- Register migration 011 only after successful schema verification.
-- No automatic execution at startup.
