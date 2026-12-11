-- REVIEW ONLY.
-- Do not execute without explicit approval and a verified backup.
-- Requires migration 009.
-- Additive tables only.
-- Existing registration, agreements, verification, users,
-- services, bookings and payments remain unchanged.

CREATE TABLE IF NOT EXISTS contractor_public_profiles (
  contractor_id CHAR(64)
    CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  slug VARCHAR(160)
    CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  published BOOLEAN NOT NULL DEFAULT FALSE,
  show_phone BOOLEAN NOT NULL DEFAULT FALSE,
  show_address BOOLEAN NOT NULL DEFAULT FALSE,
  version INT UNSIGNED NOT NULL DEFAULT 1,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
    ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (contractor_id),
  UNIQUE KEY uq_contractor_public_slug (slug)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS contractor_portfolio_categories (
  id CHAR(36)
    CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  contractor_id CHAR(64)
    CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  name VARCHAR(120) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_portfolio_category (contractor_id,name),
  UNIQUE KEY uq_category_owner (contractor_id,id),
  KEY idx_category_order (contractor_id,sort_order),
  FOREIGN KEY (contractor_id)
    REFERENCES contractor_public_profiles(contractor_id)
    ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS contractor_projects (
  id CHAR(36)
    CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  contractor_id CHAR(64)
    CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  category_id CHAR(36)
    CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  name VARCHAR(180) NOT NULL,
  description TEXT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  published BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
    ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_project_owner (contractor_id,id),
  KEY idx_project_category (contractor_id,category_id,sort_order),
  FOREIGN KEY (contractor_id,category_id)
    REFERENCES contractor_portfolio_categories(contractor_id,id)
    ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS contractor_portfolio_media (
  id CHAR(36)
    CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  contractor_id CHAR(64)
    CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  project_id CHAR(36)
    CHARACTER SET ascii COLLATE ascii_bin NULL,
  purpose ENUM('cover','project') NOT NULL,
  media_type ENUM('image','video') NOT NULL,
  storage_key VARCHAR(500) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  size_bytes BIGINT UNSIGNED NOT NULL,
  caption VARCHAR(500) NOT NULL DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0,
  is_cover BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_portfolio_storage_key (storage_key),
  KEY idx_portfolio_media (contractor_id,project_id,sort_order),
  FOREIGN KEY (contractor_id)
    REFERENCES contractor_public_profiles(contractor_id)
    ON DELETE CASCADE,
  FOREIGN KEY (contractor_id,project_id)
    REFERENCES contractor_projects(contractor_id,id)
    ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS contractor_credentials (
  id CHAR(36)
    CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  contractor_id CHAR(64)
    CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  kind ENUM('credential','award','badge') NOT NULL,
  title VARCHAR(180) NOT NULL,
  issuer VARCHAR(180) NOT NULL DEFAULT '',
  description TEXT NOT NULL,
  issued_date DATE NULL,
  public_link VARCHAR(500) NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  KEY idx_credential_order (contractor_id,sort_order),
  FOREIGN KEY (contractor_id)
    REFERENCES contractor_public_profiles(contractor_id)
    ON DELETE CASCADE
) ENGINE=InnoDB;

-- Implementation requirements:
-- Validate contractor ownership against existing accounts.
-- Never publish private verification documents.
-- Public credentials are separate from verification approval.
-- Reserve existing application route names against slug collisions.
-- Maintain stable unique slugs using database uniqueness.
-- Published profiles require explicit publication confirmation.
-- Hide blocked, deleted and unpublished contractor profiles.
-- Clean up portfolio data and owned files on account deletion.
-- Cover media must have a null project_id.
-- Project media must have a valid owned project_id.
-- Validate these rules in the API.
-- Store media files outside the database.
-- Enforce media size, type and storage quotas.
-- Ensure media authorization also checks publication state.
-- Do not duplicate existing business profile fields.
-- Do not duplicate existing booking ratings.
-- Register migration 010 only after successful schema verification.
-- No automatic execution at startup.