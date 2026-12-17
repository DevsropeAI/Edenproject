import {randomUUID} from 'node:crypto';

export async function ensureMigrationAudit(connection){
  await connection.query(`
    CREATE TABLE IF NOT EXISTS startup_migration_audit (
      id CHAR(36) PRIMARY KEY,
      migration_version VARCHAR(150) NOT NULL,
      backup_id VARCHAR(255) NOT NULL,
      status VARCHAR(20) NOT NULL,
      started_at_ms BIGINT NOT NULL,
      finished_at_ms BIGINT NULL,
      error_code VARCHAR(100) NULL,
      INDEX migration_audit_version (migration_version),
      INDEX migration_audit_started (started_at_ms)
    ) ENGINE=InnoDB
  `);

  const [columns]=await connection.query(
    'SHOW COLUMNS FROM startup_migration_audit'
  );

  const required=[
    'id',
    'migration_version',
    'backup_id',
    'status',
    'started_at_ms',
    'finished_at_ms',
    'error_code'
  ];

  for(const field of required){
    if(!columns.some(column=>column.Field===field)){
      throw Error('Incomplete migration audit schema: '+field);
    }
  }
}

export async function runAuditedMigration(
  connection,
  db,
  migration,
  backupId
){
  if(backupId==null||!String(backupId).trim()){
    throw Error('A completed database backup is required.');
  }

  const id=randomUUID();

  await connection.execute(`
    INSERT INTO startup_migration_audit
      (id,migration_version,backup_id,status,started_at_ms)
    VALUES (?,?,?,'started',?)
  `,[
    id,
    migration.version,
    String(backupId),
    Date.now()
  ]);

  try{
    const result=await migration.run(
      db,
      {connection}
    );

    const [registered]=await connection.execute(
      'SELECT version FROM schema_migrations WHERE version=?',
      [migration.version]
    );

    if(registered.length!==1){
      throw Object.assign(
        Error('Migration did not record its version.'),
        {code:'MIGRATION_VERSION_MISSING'}
      );
    }

    await connection.execute(`
      UPDATE startup_migration_audit
      SET status='applied',finished_at_ms=?
      WHERE id=?
    `,[Date.now(),id]);

    return result;
  }catch(error){
    try{
      await connection.execute(`
        UPDATE startup_migration_audit
        SET status='failed',finished_at_ms=?,error_code=?
        WHERE id=?
      `,[
        Date.now(),
        String(error.code||error.name||'MIGRATION_FAILED').slice(0,100),
        id
      ]);
    }catch(auditError){
      console.error(
        'Migration audit update failed:',
        auditError.code||auditError.name
      );
    }

    throw error;
  }
}