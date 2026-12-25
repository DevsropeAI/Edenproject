export const version='031_contractor_awards';

export async function runContractorAwardsMigration(_db,{connection:c}={}){
  if(!c)throw Error('Run through the backup-protected startup migration runner.');

  await c.query(`
    CREATE TABLE IF NOT EXISTS contractor_showcase_awards (
      id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
      contractor_id CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
      name VARCHAR(180) NOT NULL,
      sort_order INT NOT NULL DEFAULT 0,
      created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      PRIMARY KEY(id),
      KEY idx_showcase_award_order(contractor_id,sort_order),
      FOREIGN KEY(contractor_id)
        REFERENCES contractor_showcase_profiles(contractor_id)
        ON DELETE CASCADE
    ) ENGINE=InnoDB
  `);

  const [columns]=await c.query(`
    SELECT COLUMN_TYPE AS columnType,
           IS_NULLABLE AS nullable,
           COLUMN_DEFAULT AS defaultValue,
           CHARACTER_SET_NAME AS charset,
           COLLATION_NAME AS collation
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA=DATABASE()
      AND TABLE_NAME='contractor_showcase_media'
      AND COLUMN_NAME='owner_type'
  `);

  if(columns.length!==1)throw Error('Missing showcase media owner type.');

  const column=columns[0];
  const type=column.columnType;

  if(/^enum\(/i.test(type)){
    if(!type.includes("'award_image'")){
      if(!/^enum\('[a-z_]+(?:','[a-z_]+)*'\)$/i.test(type)){
        throw Error('Unexpected media owner enum definition.');
      }
      if(column.defaultValue!==null){
        throw Error('Review owner type default before migration.');
      }
      const nextType=type.slice(0,-1)+",'award_image')";
      const charset=column.charset;
      const collation=column.collation;
      if(!/^[a-z0-9_]+$/i.test(charset??'')||
         !/^[a-z0-9_]+$/i.test(collation??'')){
        throw Error('Unexpected media owner character set.');
      }
      await c.query(
        'ALTER TABLE contractor_showcase_media MODIFY COLUMN owner_type '+
        nextType+' CHARACTER SET '+charset+' COLLATE '+collation+
        (column.nullable==='YES'?' NULL':' NOT NULL')
      );
    }
  }else{
    const length=/^(?:varchar|char)\((\d+)\)$/i.exec(type);
    if(!length||Number(length[1])<11){
      throw Error('Unsupported showcase media owner column.');
    }
  }

  await c.execute(
    'INSERT INTO schema_migrations(version) VALUES (?)',
    [version]
  );
}