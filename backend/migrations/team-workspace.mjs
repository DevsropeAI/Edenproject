import {readFile} from 'node:fs/promises';

const version='015_team_workspace';

const required={
  team_members:['user_id','job_title','share_email'],
  team_projects:['id','linked_booking_id','time_zone','version'],
  team_project_members:['project_id','user_id'],
  team_tasks:['id','project_id','assignee_id','work_date','version','assignment_version'],
  team_task_mail:['event_key','recipient_id','delivery_status','next_attempt_at_ms'],
  team_board_shares:['token_hash','project_ids','expires_at_ms','revoked_at_ms']
};

export function validateTeamMigrationSql(sql){
  const expected=Object.keys(required);

  const statements=sql
    .split(';')
    .map(statement=>statement.trim())
    .filter(Boolean);

  if(statements.length!==expected.length){
    throw Error('Unexpected team migration statement count.');
  }

  for(let index=0;index<statements.length;index++){
    const statement=statements[index];

    const match=/^CREATE TABLE IF NOT EXISTS ([a-z_]+)\s*\(/i.exec(
      statement
    );

    if(!match||match[1]!==expected[index]){
      throw Error('Only reviewed team-table creation is allowed.');
    }

    if(
      !/\)\s*ENGINE=InnoDB$/i.test(statement)||
      /\b(?:DROP|TRUNCATE|ALTER|RENAME|REPLACE)\b/i.test(statement)||
      /\bAS\s+SELECT\b/i.test(statement)
    ){
      throw Error('Unsafe operation in team migration.');
    }
  }

  return statements;
}

export async function runTeamWorkspaceMigration(db,{connection}={}){
  if(!connection){
    throw Error(
      'Run migration 015 through the backup-protected startup migration system.'
    );
  }

  const c=connection;
  let locked=false;

  try{
    if(!connection){
      const [[lock]]=await c.query(
        "SELECT GET_LOCK(CONCAT(DATABASE(), ':eden-migrations'),20) AS acquired"
      );

      if(Number(lock.acquired)!==1){
        throw Error('Could not acquire team migration lock.');
      }

      locked=true;
    }

    const sql=await readFile(
      new URL('./015_team_workspace.review.sql',import.meta.url),
      'utf8'
    );

    // Validate all statements before executing any DDL.
    const statements=validateTeamMigrationSql(sql);

    // Verify existing foreign-key targets without modifying them.
    const [existing]=await c.execute(`
      SELECT TABLE_NAME,COLUMN_NAME,COLUMN_TYPE,
        CHARACTER_SET_NAME,COLLATION_NAME
      FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA=DATABASE()
        AND (
          (TABLE_NAME='users' AND COLUMN_NAME='id')
          OR
          (TABLE_NAME='bookings' AND COLUMN_NAME='id')
        )
    `);

    const usersId=existing.find(
      column=>column.TABLE_NAME==='users'
    );

    const bookingsId=existing.find(
      column=>column.TABLE_NAME==='bookings'
    );

    if(
      !usersId||
      !/^char\(64\)$/i.test(usersId.COLUMN_TYPE)||
      !bookingsId||
      !/^(?:int|bigint)(?:\(\d+\))?(?: unsigned)?$/i.test(bookingsId.COLUMN_TYPE)
    ){
      throw Error(
        'Existing user or booking identifiers are incompatible. No team tables created.'
      );
    }

    const charset=usersId.CHARACTER_SET_NAME;

    const collation=usersId.COLLATION_NAME;

    if(
      !charset||!collation||
      !/^[a-zA-Z0-9_]+$/.test(charset)||
      !/^[a-zA-Z0-9_]+$/.test(collation)
    ){
      throw Error('Cannot verify existing identifier collation.');
    }

    for(const statement of statements){
      // Match the actual existing foreign-key column types.
      // Keep ordinary project and task text in UTF-8.
      const compatible=statement
        .replace(
          /\b(user_id|assignee_id|recipient_id)\s+CHAR\(64\)/gi,
          (_,column)=>column+' CHAR(64) CHARACTER SET '+charset+
            ' COLLATE '+collation
        )
        .replace(
          /\blinked_booking_id INT\b/i,
          'linked_booking_id '+bookingsId.COLUMN_TYPE
        );

      await c.query(
        compatible+' DEFAULT CHARACTER SET utf8mb4'
      );
    }

    for(const [table,fields] of Object.entries(required)){
      const [columns]=await c.query('SHOW COLUMNS FROM '+table);

      for(const field of fields){
        if(!columns.some(column=>column.Field===field)){
          throw Error('Incomplete team workspace schema: '+table+'.'+field);
        }
      }
    }

    const [mailIndexes]=await c.query('SHOW INDEX FROM team_task_mail');

    if(!mailIndexes.some(i=>i.Column_name==='event_key'&&Number(i.Non_unique)===0)){
      throw Error('Missing unique team mail event key.');
    }

    await c.execute(
      'INSERT IGNORE INTO schema_migrations (version) VALUES (?)',
      [version]
    );

    return {version,status:'ready'};
  }finally{
    try{
      if(locked){
        await c.query("SELECT RELEASE_LOCK(CONCAT(DATABASE(), ':eden-migrations'))");
      }
    }finally{
      if(!connection)c.release();
    }
  }
}