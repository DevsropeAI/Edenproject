import {duplicateServices} from '../service-names.mjs';

export const version = '018_service_catalog_lifecycle';

export async function runServiceCatalogMigration(_db, {connection: c} = {}) {
  if (!c) throw Error('Run through the backup-protected startup migration runner.');
  const [columns] = await c.query("SHOW COLUMNS FROM services LIKE 'archived_at'");
  if (!columns.length) await c.query('ALTER TABLE services ADD COLUMN archived_at DATETIME(6) NULL DEFAULT NULL');

  await c.beginTransaction();
  try {
    const [rows] = await c.query('SELECT * FROM services WHERE archived_at IS NULL FOR UPDATE');
    for (const {id} of duplicateServices(rows)) {
      // Keep original IDs and configuration for bookings and contractor history.
      await c.execute('UPDATE services SET active=0, archived_at=UTC_TIMESTAMP(6) WHERE id=?', [id]);
    }
    await c.execute('INSERT INTO schema_migrations (version) VALUES (?)', [version]);
    await c.commit();
  } catch (error) {
    await c.rollback();
    throw error;
  }
}
