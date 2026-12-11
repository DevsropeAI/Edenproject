import fs from 'node:fs';
import assert from 'node:assert/strict';

const changes=new Map();

function read(file){
  return changes.get(file)?.source
    ??fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n');
}

function save(file,source){
  const original=changes.get(file)?.original
    ??fs.readFileSync(file,'utf8');

  changes.set(file,{original,source});
}

function replace(file,before,after){
  const source=read(file);

  assert.equal(
    source.split(before).length-1,
    1,
    'Unexpected source in '+file+'. No changes written.'
  );

  save(file,source.replace(before,after));
}

function replaceRange(file,start,end,replacement){
  const source=read(file);

  assert.equal(source.split(start).length-1,1);
  assert.equal(source.split(end).length-1,1);

  const from=source.indexOf(start);
  const to=source.indexOf(end,from);

  assert.ok(to>from,'Unexpected source range: '+file);

  save(
    file,
    source.slice(0,from)+replacement+source.slice(to)
  );
}

// 1. Remove contractor-side management permissions.
// Preserve all authenticated admin portfolio operations.

const routes='backend/contractor-portfolio-routes.mjs';

replaceRange(
  routes,
  '  let contractorId;',
  "  if(suffix===''){",
  `  if(!admin){
    fail(403,'Portfolio management is restricted to administrators.');
  }

  const match=/^\\/api\\/admin\\/contractor-portfolio\\/([a-f0-9]{64})(\\/.*)?$/.exec(path);

  if(!match){
    fail(404,'Portfolio endpoint unavailable.');
  }

  const contractorId=match[1];
  const suffix=match[2]??'';

`
);

// 2. Remove only the recently added Flutter editor.

const screen=
  'lib/features/home/presentation/screens/contractor_business_screen.dart';

replace(
  screen,
  "import 'contractor_portfolio_panel.dart';\n",
  ''
);

replace(
  screen,
  "          if (data['profile'] != null)\n            const ContractorPortfolioPanel(),\n",
  ''
);

// 3. Prevent the previous installer from restoring
// contractor-side editing in the future.
// Preserve its admin integration.

const installer='scripts/install-contractor-portfolio-ui.mjs';

replaceRange(
  installer,
  'const flutter=',
  'for(const [file,{original,source}] of changes)',
  '// Portfolio editing is restricted to the admin interface.\n\n'
);

// 4. Update regression tests to enforce the new policy.
// Keep the existing admin and HTTP authentication tests.

const tests='backend/contractor-portfolio-routes.test.mjs';

replaceRange(
  tests,
  "test('contractors can list their own portfolio'",
  "test('admin route supports a selected contractor'",
  `test('contractors cannot manage portfolio content',async()=>{
  const {route,calls}=fixture();

  const requests=[
    ['GET',''],
    ['POST','/categories'],
    ['POST','/categories/'+id],
    ['DELETE','/categories/'+id],
    ['POST','/projects'],
    ['POST','/projects/'+id],
    ['DELETE','/projects/'+id]
  ];

  for(const [method,suffix] of requests){
    await assert.rejects(
      route({
        method,
        path:'/api/contractor-portfolio'+suffix
      }),
      error=>error.status===403
    );
  }

  assert.equal(calls.length,0);
});

test('customers cannot manage portfolio content',async()=>{
  const {route,calls}=fixture();

  await assert.rejects(
    route({
      user:{
        id:owner,
        role:'customer',
        contractor:0
      },
      method:'POST',
      path:'/api/contractor-portfolio/projects'
    }),
    error=>error.status===403
  );

  assert.equal(calls.length,0);
});

test('anonymous users cannot manage portfolios',async()=>{
  const {route,calls}=fixture();

  await assert.rejects(
    route({user:null}),
    error=>error.status===403
  );

  assert.equal(calls.length,0);
});

test('contractors cannot bypass restrictions through admin URLs',async()=>{
  const {route,calls}=fixture();

  await assert.rejects(
    route({
      path:'/api/admin/contractor-portfolio/'+other,
      method:'POST'
    }),
    error=>error.status===403
  );

  assert.equal(calls.length,0);
});

`
);

replaceRange(
  tests,
  "test('delete operations remain scoped to the owner'",
  "test('real HTTP admin and session authentication gates protect portfolio routes'",
  `test('admin delete operations remain scoped to selected contractor',async()=>{
  const {route,calls}=fixture();

  await route({
    admin:true,
    method:'DELETE',
    path:'/api/admin/contractor-portfolio/'+other+'/projects/'+id
  });

  assert.deepEqual(calls,[
    ['deleteProject',other,id]
  ]);
});

test('admin can create portfolio categories',async()=>{
  const {route,calls}=fixture();

  await route({
    admin:true,
    method:'POST',
    path:'/api/admin/contractor-portfolio/'+other+'/categories'
  });

  assert.deepEqual(calls,[
    ['saveCategory',other,{name:'Patio'},null]
  ]);
});

test('admin can create portfolio projects',async()=>{
  const {route,calls}=fixture();

  const body={
    name:'Garden project',
    categoryId:id
  };

  await route({
    admin:true,
    method:'POST',
    path:'/api/admin/contractor-portfolio/'+other+'/projects',
    read:async()=>body
  });

  assert.deepEqual(calls,[
    ['saveProject',other,body,null]
  ]);
});

test('unsupported admin HTTP methods are rejected',async()=>{
  const {route}=fixture();

  await assert.rejects(
    route({
      admin:true,
      method:'PATCH',
      path:'/api/admin/contractor-portfolio/'+other
    }),
    error=>error.status===405
  );
});

`
);

// 5. Verify authenticated contractor HTTP requests
// cannot reach portfolio database operations.

save(tests,read(tests)+`
test('authenticated contractor HTTP requests cannot mutate portfolios',async()=>{
  const db={
    async execute(sql){
      if(sql.includes('FROM sessions JOIN users')){
        return [[{
          id:owner,
          role:'contractor',
          contractor:1,
          blocked:0
        }]];
      }

      assert.fail('Unexpected database query: '+sql);
    },

    async getConnection(){
      assert.fail('Contractor reached portfolio database');
    }
  };

  const server=createApi({
    db,
    adminKey:'test-admin-key',
    contractorPublicProfiles:true
  });

  await new Promise(resolve=>
    server.listen(0,'127.0.0.1',resolve)
  );

  try{
    const base='http://127.0.0.1:'+server.address().port;

    for(const [method,suffix] of [
      ['GET',''],
      ['POST','/categories'],
      ['POST','/categories/'+id],
      ['DELETE','/categories/'+id],
      ['POST','/projects'],
      ['POST','/projects/'+id],
      ['DELETE','/projects/'+id]
    ]){
      const result=await fetch(
        base+'/api/contractor-portfolio'+suffix,
        {
          method,
          headers:{
            Authorization:'Bearer contractor-test-session',
            'Content-Type':'application/json'
          },
          ...(method==='POST'
            ?{body:JSON.stringify({name:'Test'})}
            :{})
        }
      );

      assert.equal(result.status,403);
      await result.text();
    }

    const bypass=await fetch(
      base+'/api/admin/contractor-portfolio/'+owner,
      {
        headers:{
          Authorization:'Bearer contractor-test-session'
        }
      }
    );

    assert.equal(bypass.status,401);
    await bypass.text();

  }finally{
    await new Promise(resolve=>server.close(resolve));
  }
});
`);

// 6. Confirm only intended integrations are being removed.

assert.ok(
  !read(screen).includes('ContractorPortfolioPanel')
);

assert.ok(
  !read(installer).includes('ContractorPortfolioPanel')
);

const panel=
  'lib/features/home/presentation/screens/contractor_portfolio_panel.dart';

assert.ok(
  fs.readFileSync(panel,'utf8').includes(
    'class ContractorPortfolioPanel'
  ),
  'Unexpected portfolio panel file.'
);

function verifyReferences(directory){
  for(const entry of fs.readdirSync(directory,{
    withFileTypes:true
  })){
    const file=directory+'/'+entry.name;

    if(entry.isDirectory()){
      verifyReferences(file);
    }else if(file.endsWith('.dart')&&file!==panel){
      const source=read(file);

      assert.ok(
        !source.includes('contractor_portfolio_panel.dart')&&
        !source.includes('ContractorPortfolioPanel'),
        'Unexpected portfolio reference: '+file
      );
    }
  }
}

verifyReferences('lib');

// All checks above must pass before any writes.

for(const [file,{original,source}] of changes){
  fs.writeFileSync(
    file,
    original.includes('\r\n')
      ?source.replace(/\n/g,'\r\n')
      :source
  );

  console.log('Updated: '+file);
}

// Remove only the newly introduced contractor editor.
fs.unlinkSync(panel);

console.log('Removed contractor-side portfolio editor.');
console.log('PASS: Admin-only portfolio management installed.');
console.log('Admin portfolio interface retained.');
console.log('Existing contractor business functionality retained.');
console.log('No database operations or Git changes performed.');