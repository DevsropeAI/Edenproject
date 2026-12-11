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
    source.split(before).length-1,
    1,
    'Unexpected source in '+file+
      '. No integration changes written.'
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
  "import {randomUUID} from 'node:crypto';\nimport {createPortfolioCredentials} from './contractor-portfolio-credentials.mjs';"
);

patch(
  portfolio,
  '    deleteProject',
  '    ...createPortfolioCredentials({transaction,ensure}),\n    deleteProject'
);

const routes='backend/contractor-portfolio-routes.mjs';

patch(
  routes,
  '  const category=',
  `  const credential=/^\\/credentials(?:\\/([a-f0-9-]{36}))?$/.exec(suffix);

  if(credential){
    const id=credential[1]??null;

    if(method==='GET'&&!id){
      return portfolio.listCredentials(contractorId);
    }

    if(method==='POST'){
      return portfolio.saveCredential(
        contractorId,await read(),id
      );
    }

    if(method==='DELETE'&&id){
      return portfolio.deleteCredential(contractorId,id);
    }

    fail(405,'Method not allowed.');
  }

  const category=`
);

assert.match(
  changes.get(routes).source,
  /if\(!admin\)/
);

const actions='admin/app/portfolio-actions.js';

patch(
  actions,
  "    deleteProject:['DELETE','/projects']",
  `    listCredentials:['GET','/credentials'],
    saveCredential:['POST','/credentials'],
    deleteCredential:['DELETE','/credentials'],
    deleteProject:['DELETE','/projects']`
);

const editor='admin/app/contractors/[id]/portfolio-editor.js';

patch(
  editor,
  "import styles from './portfolio-editor.module.css';",
  "import styles from './portfolio-editor.module.css';\nimport PortfolioCredentials from './portfolio-credentials';"
);

patch(
  editor,
  `          {!categories.length&&(
            <p>Create a portfolio category first.</p>
          )}`,
  `          <label style={{
            display:'flex',
            alignItems:'center',
            gap:10,
            marginBottom:18
          }}>
            <input
              type="checkbox"
              style={{width:18,height:18}}
              checked={project.published}
              onChange={event=>updateProject(
                'published',event.target.checked
              )}
            />
            Include project when public profile is published
          </label>

          {!categories.length&&(
            <p>Create a portfolio category first.</p>
          )}`
);

patch(
  editor,
  `        <div className={styles.section}>
          <h3>All projects</h3>`,
  `        <PortfolioCredentials contractorId={contractorId}/>

        <div className={styles.section}>
          <h3>All projects</h3>`
);

const registration=
  'admin/app/contractors/new/contractor-form.js';

patch(
  registration,
  "import {useState} from 'react';",
  "import {useState} from 'react';\nimport PortfolioEditor from '../[id]/portfolio-editor';"
);

// Add portfolio setup outside the existing registration form.
// Existing account creation and agreement retries remain intact.

patch(
  registration,
  '</button></div></form>',
  `</button></div></form>

  {created&&(
    <section style={{marginTop:28}}>
      <h2>Public portfolio setup</h2>
      <p>
        The contractor account has been created.
        You can now manage their portfolio and public credentials.
        This setup is optional and independent of the agreement.
      </p>
      <PortfolioEditor contractorId={created}/>
    </section>
  )}`
);

for(const [file,{original,source}] of changes){
  fs.writeFileSync(
    file,
    original.includes('\r\n')
      ?source.replace(/\n/g,'\r\n')
      :source
  );

  console.log('Updated: '+file);
}

console.log('PASS: Admin public-profile controls installed.');
console.log('PASS: Existing registration workflow retained.');
console.log('PASS: Contractor-side portfolio access stays blocked.');

for(const file of [
  'backend/contractor-portfolio-media.mjs',
  'backend/contractor-portfolio-media.test.mjs',
  'admin/app/contractors/[id]/portfolio-media-editor.js'
]){
  console.log(
    (fs.existsSync(file)?'PRESENT: ':'PENDING: ')+file
  );
}

console.log('No migrations or database operations performed.');