-- Review only. Apply with the versioned runner after backup approval.
CREATE TABLE IF NOT EXISTS service_categories (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  UNIQUE KEY uq_service_categories_name (name)
) ENGINE=InnoDB;
-- Runner checks information_schema before adding this nullable link.
ALTER TABLE services ADD COLUMN category_id INT UNSIGNED NULL DEFAULT NULL;
ALTER TABLE services ADD CONSTRAINT fk_services_category
  FOREIGN KEY (category_id) REFERENCES service_categories(id);
INSERT IGNORE INTO schema_migrations (version) VALUES ('005_service_categories');
