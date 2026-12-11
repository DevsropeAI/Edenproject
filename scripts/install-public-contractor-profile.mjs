import fs from 'node:fs';
import assert from 'node:assert/strict';

const changes=new Map();

function patch(file,before,after){
  const original=changes.get(file)?.original
    ??fs.readFileSync(file,'utf8');

  const source=changes.get(file)?.source
    ??original.replace(/\r\n/g,'\n');

  if(source.includes(after))return;

  assert.equal(
    source.split(before).length-1,1,
    'Unexpected source: '+file+'. No integration changes written.'
  );

  changes.set(file,{
    original,
    source:source.replace(before,after)
  });
}

const portfolio='backend/contractor-portfolio.mjs';

patch(
  portfolio,
  "import {randomUUID} from 'node:crypto';",
  "import {randomUUID} from 'node:crypto';\nimport {createProfileMedia} from './contractor-profile-media.mjs';"
);

patch(
  portfolio,
  '    ...createPortfolioCredentials({transaction,ensure}),',
  '    ...createPortfolioCredentials({transaction,ensure}),\n    ...createProfileMedia({transaction,ensure,ownedProject}),'
);

const routes='backend/contractor-portfolio-routes.mjs';

patch(
  routes,
  '  const credential=',
  `  if(suffix==='/visibility'&&method==='POST'){
    return portfolio.saveVisibility(contractorId,await read());
  }

  const media=/^\\/media(?:\\/([a-f0-9-]{36}))?$/.exec(suffix);

  if(media){
    const id=media[1]??null;

    if(method==='GET'){
      return id
        ?portfolio.readMedia(contractorId,id)
        :portfolio.listMedia(contractorId);
    }

    if(method==='POST'&&!id){
      return portfolio.uploadImage(contractorId,await read());
    }

    if(method==='DELETE'&&id){
      return portfolio.deleteMedia(contractorId,id);
    }

    fail(405,'Method not allowed.');
  }

  const credential=`
);

const server='backend/server.mjs';

patch(
  server,
  "import {createContractorPortfolio} from './contractor-portfolio.mjs';",
  "import {createContractorPortfolio} from './contractor-portfolio.mjs';\nimport {createPublicContractors} from './public-contractor-profile.mjs';"
);

patch(
  server,
  '  const portfolio=createContractorPortfolio({',
  `  const publicContractors=createPublicContractors({
    run,first,enabled:contractorPublicProfiles
  });

  const portfolio=createContractorPortfolio({`
);

patch(
  server,
  "    const authorization = req.headers.authorization ?? '';",
  `    const publicProfile=/^\\/api\\/public-contractors\\/([a-z0-9-]{1,160})(?:\\/media\\/([a-f0-9-]{36}))?$/.exec(path);

    if(publicProfile&&method==='GET'){
      return publicProfile[2]
        ?publicContractors.media(publicProfile[1],publicProfile[2])
        :publicContractors.profile(publicProfile[1]);
    }

    const authorization = req.headers.authorization ?? '';`
);

patch(
  server,
  `          portfolio,path,method,admin:true,
          read:()=>readJson(req,32768)`,
  `          portfolio,path,method,admin:true,
          read:()=>readJson(req,
            method==='POST'&&path.endsWith('/media')
              ?3000000:32768
          )`
);

const actions='admin/app/portfolio-actions.js';

patch(
  actions,
  "    deleteProject:['DELETE','/projects']",
  `    listMedia:['GET','/media'],
    uploadImage:['POST','/media'],
    readMedia:['GET','/media'],
    deleteMedia:['DELETE','/media'],
    saveVisibility:['POST','/visibility'],
    deleteProject:['DELETE','/projects']`
);

const editor='admin/app/contractors/[id]/portfolio-editor.js';

patch(
  editor,
  "import PortfolioCredentials from './portfolio-credentials';",
  "import PortfolioCredentials from './portfolio-credentials';\nimport ProfilePublication from './profile-publication';"
);

patch(
  editor,
  '        <PortfolioCredentials contractorId={contractorId}/>',
  `        <ProfilePublication
          contractorId={contractorId}
          projects={projects}
          identity={data.publicProfile}
          onChanged={load}
        />

        <PortfolioCredentials contractorId={contractorId}/>`
);

patch(
  editor,
  'No media displayed yet',
  'Manage photographs in the gallery section'
);

// Public profile UI is reserved for the separate Next.js website.

assert.match(changes.get(routes).source,/if\(!admin\)/);

for(const [file,{original,source}] of changes){
  fs.writeFileSync(
    file,
    original.includes('\r\n')
      ?source.replace(/\n/g,'\r\n')
      :source
  );

  console.log('Updated: '+file);
}

console.log('PASS: Admin media and publication integrated.');
console.log('PASS: Public profile backend retained for future website.');
console.log('No migration or Git operations performed.');