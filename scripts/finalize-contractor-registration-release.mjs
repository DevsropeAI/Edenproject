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

function patch(file,before,after){
  const source=read(file);

  assert.equal(
    source.split(before).length-1,
    1,
    'Unexpected source: '+file+'. No changes written.'
  );

  save(file,source.replace(before,after));
}

// 1. Remove public contractor profile routing from Flutter.
// Keep all existing customer and contractor routes.

const router='lib/core/router/app_router.dart';

patch(
  router,
  "import '../../features/home/presentation/screens/public_contractor_profile.dart';\n",
  ''
);

patch(
  router,
  `
      // Public business profiles must work for guests
      // and signed-in customers or contractors.
      if (state.fullPath == '/:slug') return null;`,
  ''
);

patch(
  router,
  `      GoRoute(
        path: '/:slug',
        builder: (context, state) => PublicContractorProfile(
          slug: state.pathParameters['slug']!,
        ),
      ),
`,
  ''
);

// 2. Prevent the previous installer from restoring
// the Flutter public route.

const installer='scripts/install-public-contractor-profile.mjs';

const installerSource=read(installer);

const start=installerSource.indexOf(
  "const router='lib/core/router/app_router.dart';"
);

const end=installerSource.indexOf(
  'assert.match(changes.get(routes).source',
  start
);

assert.ok(start>=0&&end>start,
  'Unexpected previous installer source.');

save(
  installer,
  installerSource.slice(0,start)+
  '// Public profile UI is reserved for the separate Next.js website.\n\n'+
  installerSource.slice(end)
);

patch(
  installer,
  "console.log('PASS: Read-only public profile route installed.');",
  "console.log('PASS: Public profile backend retained for future website.');"
);

// 3. Require a business logo for new admin registrations.
// Do not change existing accounts or legacy registration APIs.

const registration=
  'admin/app/contractors/new/contractor-form.js';

patch(
  registration,
  'Logo / profile photo (optional)',
  'Logo / profile photo (required)'
);

patch(
  registration,
  '  if(step<5){navigateStep(1);return;}',
  `  if(!created&&(step===1||step===5)&&!documents.profile){
    setError('Upload the business logo or professional profile photo.');
    return;
  }
  if(step<5){navigateStep(1);return;}`
);

// 4. Prepare the future public website URL.
// Never assume that the admin or Flutter origin is
// the future public website domain.

const actions='admin/app/portfolio-actions.js';

patch(
  actions,
  '    return {ok:true,data:result};',
  `    if(action==='list'&&result?.publicProfile){
      let publicUrl=null;

      const configured=
        process.env.QC_PUBLIC_WEBSITE_URL?.trim();

      if(configured){
        try{
          const site=new URL(configured);
          const slug=result.publicProfile.slug;

          if(
            site.protocol==='https:'&&
            !site.username&&!site.password&&
            /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
          ){
            publicUrl=new URL(
              '/'+encodeURIComponent(slug),
              site.origin
            ).href;
          }
        }catch{
          publicUrl=null;
        }
      }

      return {
        ok:true,
        data:{
          ...result,
          publicProfile:{
            ...result.publicProfile,
            publicUrl
          }
        }
      };
    }

    return {ok:true,data:result};`
);

// 5. Display the reserved business URL in admin.
// Only link externally when a website is configured
// and the contractor profile has been published.

const editor=
  'admin/app/contractors/[id]/portfolio-editor.js';

patch(
  editor,
  '<strong>Public profile slug</strong>',
  '<strong>Business profile URL</strong>'
);

patch(
  editor,
  '<code>/{data.publicProfile.slug}</code>',
  `<code>
    {data.publicProfile.publicUrl||
      '/'+data.publicProfile.slug}
  </code>

  {data.publicProfile.publicUrl?(
    data.publicProfile.published?(
      <a
        href={data.publicProfile.publicUrl}
        target="_blank"
        rel="noopener noreferrer">
        Open public business profile
      </a>
    ):(
      <small>
        URL reserved. Publish when ready.
      </small>
    )
  ):(
    <small>
      URL reserved for the future Quality Copilot website.
      The public website is not configured yet.
    </small>
  )}`
);

// 6. Confirm contractor-side management remains removed.

const business=
  'lib/features/home/presentation/screens/contractor_business_screen.dart';

assert.ok(
  !read(business).includes('ContractorPortfolioPanel'),
  'Contractor portfolio editor is unexpectedly present.'
);

assert.match(
  read('backend/contractor-portfolio-routes.mjs'),
  /if\(!admin\)/
);

const screen=
  'lib/features/home/presentation/screens/public_contractor_profile.dart';

assert.ok(
  read(screen).includes('class PublicContractorProfile'),
  'Unexpected public profile file.'
);

function verifyReferences(directory){
  if(!fs.existsSync(directory))return;

  for(const entry of fs.readdirSync(directory,{
    withFileTypes:true
  })){
    const file=directory+'/'+entry.name;

    if(entry.isDirectory()){
      verifyReferences(file);
    }else if(file.endsWith('.dart')&&file!==screen){
      const source=read(file);

      assert.ok(
        !source.includes('public_contractor_profile.dart')&&
        !source.includes('PublicContractorProfile'),
        'Unexpected public profile reference: '+file
      );
    }
  }
}

verifyReferences('lib');
verifyReferences('test');

// Apply only after all checks have passed.

for(const [file,{original,source}] of changes){
  fs.writeFileSync(
    file,
    original.includes('\r\n')
      ?source.replace(/\n/g,'\r\n')
      :source
  );

  console.log('Updated: '+file);
}

// Remove only the newly added Flutter public profile screen.
fs.unlinkSync(screen);

console.log('PASS: Flutter public profile page removed.');
console.log('PASS: Contractor portfolio editor remains removed.');
console.log('PASS: Admin registration and portfolio retained.');
console.log('PASS: Future website URL support installed.');
console.log('PASS: Public profile backend retained.');
console.log('No database migrations or Git operations performed.');