import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

import {
  runAuditedMigration
} from './migration-audit.mjs';

import {
  validateTeamMigrationSql
} from './team-workspace.mjs';

function fixture({registered=true}={}){
  const calls=[];

  const connection={
    async execute(sql,args=[]){
      calls.push({
        sql:sql.trim(),
        args
      });

      if(sql.includes('SELECT version FROM schema_migrations')){
        return [
          registered
            ?[{version:'015_team_workspace'}]
            :[]
        ];
      }

      return [{affectedRows:1}];
    }
  };

  return {connection,calls};
}

test('migration records backup and completes only after version is registered',async()=>{
  const {connection,calls}=fixture();

  const migration={
    version:'015_team_workspace',
    async run(db,options){
      assert.equal(options.connection,connection);

      calls.push({sql:'migration executed'});

      return {status:'ready'};
    }
  };

  const result=await runAuditedMigration(
    connection,
    {},
    migration,
    'backup-test-001'
  );

  assert.equal(result.status,'ready');

  assert.match(
    calls[0].sql,
    /INSERT INTO startup_migration_audit/
  );

  assert.equal(calls[0].args[1],'015_team_workspace');
  assert.equal(calls[0].args[2],'backup-test-001');

  assert.equal(calls[1].sql,'migration executed');

  assert.match(
    calls[2].sql,
    /SELECT version FROM schema_migrations/
  );

  assert.match(
    calls[3].sql,
    /status='applied'/
  );
});

test('failed migrations retain their audit attempt',async()=>{
  const {connection,calls}=fixture();

  const migration={
    version:'015_team_workspace',
    async run(){
      throw Object.assign(
        Error('Test migration failure'),
        {code:'TEST_FAILURE'}
      );
    }
  };

  await assert.rejects(
    runAuditedMigration(
      connection,
      {},
      migration,
      'backup-test-002'
    ),
    {code:'TEST_FAILURE'}
  );

  assert.match(
    calls.at(-1).sql,
    /status='failed'/
  );

  assert.equal(calls.at(-1).args[1],'TEST_FAILURE');

  assert.ok(
    calls.every(call=>!/\b(?:DELETE|TRUNCATE|DROP)\b/i.test(call.sql))
  );
});

test('migration is never executed without a backup reference',async()=>{
  const {connection,calls}=fixture();

  await assert.rejects(
    runAuditedMigration(
      connection,
      {},
      {
        version:'015_team_workspace',
        async run(){
          assert.fail('Migration must not run.');
        }
      },
      null
    ),
    /backup is required/
  );

  assert.equal(calls.length,0);
});

test('migration cannot report success without its version record',async()=>{
  const {connection,calls}=fixture({registered:false});

  await assert.rejects(
    runAuditedMigration(
      connection,
      {},
      {
        version:'015_team_workspace',
        async run(){}
      },
      'backup-test-003'
    ),
    {code:'MIGRATION_VERSION_MISSING'}
  );

  assert.match(
    calls.at(-1).sql,
    /status='failed'/
  );
});

test('reviewed team migration creates six independent tables only',async()=>{
  const sql=await readFile(
    new URL(
      './015_team_workspace.review.sql',
      import.meta.url
    ),
    'utf8'
  );

  const statements=validateTeamMigrationSql(sql);

  assert.equal(statements.length,6);

  assert.ok(statements.every(
    statement=>/^CREATE TABLE IF NOT EXISTS team_/.test(statement)
  ));

  for(const unsafe of [
    'DROP TABLE users',
    'TRUNCATE TABLE bookings',
    'DELETE FROM bookings',
    'ALTER TABLE users DROP COLUMN role',
    'UPDATE bookings SET details=NULL',
    'DROP DATABASE eden'
  ]){
    assert.throws(
      ()=>validateTeamMigrationSql(sql+'\n'+unsafe+';')
    );
  }
});