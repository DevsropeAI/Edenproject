-- REVIEW ONLY. Do not execute without approved backup/scratch verification.
-- Additive contractor onboarding; no existing columns or records are changed.
-- IDs mirror existing logical identifiers. No foreign keys are added: existing
-- account/service collations are preserved, and APIs validate references.

CREATE TABLE IF NOT EXISTS contractor_profiles (
  user_id CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  details JSON NOT NULL,
  version INT UNSIGNED NOT NULL DEFAULT 1,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
    ON UPDATE CURRENT_TIMESTAMP(6)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS contractor_subservices (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  service_id VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  name VARCHAR(120) NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
    ON UPDATE CURRENT_TIMESTAMP(6),
  KEY idx_contractor_subservices_parent (service_id,active,id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS contractor_subservice_selections (
  user_id CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  subservice_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (user_id,subservice_id),
  KEY idx_contractor_subservice_selection (subservice_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS contractor_agreements (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  contractor_id CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  version INT UNSIGNED NOT NULL DEFAULT 1,
  status VARCHAR(16) NOT NULL DEFAULT 'draft',
  is_placeholder BOOLEAN NOT NULL DEFAULT TRUE,
  snapshot JSON NOT NULL,
  content_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  signature JSON NULL,
  sent_at TIMESTAMP(6) NULL,
  signed_at TIMESTAMP(6) NULL,
  email_status VARCHAR(16) NOT NULL DEFAULT 'not_sent',
  signed_email_status VARCHAR(16) NOT NULL DEFAULT 'not_sent',
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  UNIQUE KEY uq_contractor_agreement_revision (contractor_id,version),
  KEY idx_contractor_agreement_status (contractor_id,status,created_at)
) ENGINE=InnoDB;

-- Store profile fields/service-area selections inside contractor_profiles.details.
-- Existing users.service + contractor_services remain the main service sources.
-- Existing account_images remains the store for profile, ID and insurance images.
-- Agreement snapshots are immutable once issued; revisions create a new row.
-- No plaintext password, bank details or account number is stored in new tables.
-- Example sub-services are created by an idempotent seed script, not this SQL.
-- Runner must check each table/column and record 009_contractor_onboarding only
-- after validation succeeds. Migration execution is manual, not automatic.
