-- 012_website_projects: projects shown on the public website (/projects,
-- /categories), managed from the admin "Website projects" section.
-- Categories are two levels: main categories (Interior, Landscape, ...) and
-- subcategories under them (Kitchens, Bathrooms, ...). A project belongs to
-- one category of either level. Photo files are stored outside the database.

CREATE TABLE IF NOT EXISTS website_project_categories (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  parent_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  slug VARCHAR(90) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  name VARCHAR(80) NOT NULL,
  icon VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'grid',
  image_key VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
  image_mime VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin NULL,
  image_size INT UNSIGNED NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_website_project_category_slug (slug),
  KEY idx_website_project_category_parent (parent_id, sort_order),
  CONSTRAINT fk_website_project_category_parent FOREIGN KEY (parent_id)
    REFERENCES website_project_categories (id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS website_projects (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  slug VARCHAR(170) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  title VARCHAR(160) NOT NULL,
  category_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  description TEXT NOT NULL,
  published TINYINT(1) NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_website_project_slug (slug),
  KEY idx_website_project_category (category_id),
  KEY idx_website_project_order (published, sort_order),
  CONSTRAINT fk_website_project_category FOREIGN KEY (category_id)
    REFERENCES website_project_categories (id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS website_project_photos (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  project_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  title VARCHAR(160) NOT NULL DEFAULT '',
  description TEXT NOT NULL,
  storage_key VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  mime_type VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  size_bytes INT UNSIGNED NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_website_project_photo_key (storage_key),
  KEY idx_website_project_photo_order (project_id, sort_order),
  CONSTRAINT fk_website_project_photo_project FOREIGN KEY (project_id)
    REFERENCES website_projects (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Starting categories, matching the ones the website already shows.
INSERT IGNORE INTO website_project_categories (id,parent_id,slug,name,icon,sort_order) VALUES
 ('0a000000-0000-4000-8000-000000000001',NULL,'interior','Interior','sofa',0),
 ('0a000000-0000-4000-8000-000000000002',NULL,'landscape','Landscape','plant',1),
 ('0a000000-0000-4000-8000-000000000003',NULL,'residential','Residential','house',2),
 ('0a000000-0000-4000-8000-000000000004',NULL,'renovation','Renovation','tools',3);
INSERT IGNORE INTO website_project_categories (id,parent_id,slug,name,icon,sort_order) VALUES
 ('0b000000-0000-4000-8000-000000000001','0a000000-0000-4000-8000-000000000001','kitchens','Kitchens','kitchen',0),
 ('0b000000-0000-4000-8000-000000000002','0a000000-0000-4000-8000-000000000001','bathrooms','Bathrooms','bath',1),
 ('0b000000-0000-4000-8000-000000000003','0a000000-0000-4000-8000-000000000001','living-rooms','Living Rooms','sofa',2),
 ('0b000000-0000-4000-8000-000000000004','0a000000-0000-4000-8000-000000000001','bedrooms','Bedrooms','bed',3),
 ('0b000000-0000-4000-8000-000000000005','0a000000-0000-4000-8000-000000000001','interiors','Interiors','door',4),
 ('0b000000-0000-4000-8000-000000000006','0a000000-0000-4000-8000-000000000002','outdoor','Outdoor & Garden','plant',0),
 ('0b000000-0000-4000-8000-000000000007','0a000000-0000-4000-8000-000000000003','exteriors','Exteriors','house',0);
