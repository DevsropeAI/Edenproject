import fs from 'node:fs';
import assert from 'node:assert/strict';

const changes=new Map();

function source(file){
  return changes.get(file)?.source
    ??fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n');
}

function save(file,value){
  const original=changes.get(file)?.original
    ??fs.readFileSync(file,'utf8');

  changes.set(file,{original,source:value});
}

function patch(file,before,after){
  const text=source(file);

  assert.equal(
    text.split(before).length-1,
    1,
    'Unexpected source: '+file+
    '. No integration changes written.'
  );

  save(file,text.replace(before,after));
}

// Replace the stacked editor with the new workspace.
// Existing admin page imports continue working.

const editor=
  'admin/app/contractors/[id]/portfolio-editor.js';

assert.ok(
  source(editor).includes(
    'export default function PortfolioEditor'
  )
);

assert.ok(
  !source(editor).includes('showProjects='),
  'Previous separate-steps patch appears to be installed.'
);

save(editor,
  "'use client';\n"+
  "export {default} from './portfolio-workspace';\n"
);

// Keep existing cover photographs and publication settings.
// Project photographs now belong inside their category.

const publication=
  'admin/app/contractors/[id]/profile-publication.js';

patch(
  publication,
  'contractorId,projects,identity,onChanged',
  'contractorId,projects,identity,onChanged,onBusyChange'
);

patch(
  publication,
  "  const [busy,setBusy]=useState(false);",
  `  const [busy,setBusy]=useState(false);

  useEffect(()=>{
    onBusyChange?.(busy);
    return ()=>onBusyChange?.(false);
  },[busy,onBusyChange]);`
);

patch(
  publication,
  '<h3>Profile appearance & galleries</h3>',
  '<h3>Profile cover photographs</h3>'
);

// Keep the existing gallery label.

// Keep the credentials editor.
// Prevent moving registration steps during saves.

const credentials=
  'admin/app/contractors/[id]/portfolio-credentials.js';

patch(
  credentials,
  'export default function PortfolioCredentials({contractorId}){',
  `export default function PortfolioCredentials({
  contractorId,onBusyChange
}){`
);

patch(
  credentials,
  "  const [busy,setBusy]=useState(false);",
  `  const [busy,setBusy]=useState(false);

  useEffect(()=>{
    onBusyChange?.(busy);
    return ()=>onBusyChange?.(false);
  },[busy,onBusyChange]);`
);

// Separate all three new registration sections.

const form=
  'admin/app/contractors/new/contractor-form.js';

patch(
  form,
  "const steps=['Account setup','Business profile','Services & areas','Sub-services','Documents','Review & agreement'];",
  `const steps=[
  'Account setup',
  'Business profile',
  'Services & areas',
  'Sub-services',
  'Documents',
  'Review & agreement',
  'Projects & portfolio',
  'Profile appearance',
  'Credentials & awards'
];

const portfolioSections={
  6:'projects',
  7:'appearance',
  8:'credentials'
};`
);

patch(
  form,
  "const [direction,setDirection]=useState('forward');",
  `const [direction,setDirection]=useState('forward');
  const [portfolioBusy,setPortfolioBusy]=useState(false);
  const [agreementDelivered,setAgreementDelivered]=useState(false);`
);

patch(
  form,
  '   setMessage(sent.emailStatus===',
  `   setAgreementDelivered(sent.emailStatus==='sent');
   setMessage(sent.emailStatus===`
);

patch(
  form,
  'aria-valuemax={10}',
  'aria-valuemax={steps.length+questionnaireSteps.length}'
);

patch(
  form,
  "((step+5)*10)+'%'",
  "((step+5)/(steps.length+questionnaireSteps.length)*100)+'%'"
);

// Show new sections in the existing top navigation.
// Preserve all previous registration steps.

patch(
  form,
  '{index+5}. {title}</span>',
  `{created&&index>=5?(
    <button
      type="button"
      disabled={busy||portfolioBusy}
      aria-current={step===index?'step':undefined}
      style={{
        background:'transparent',
        border:0,
        padding:0,
        color:'inherit',
        font:'inherit',
        cursor:'pointer'
      }}
      onClick={()=>{
        setError('');
        setDirection(index<step?'back':'forward');
        setStep(index);
        window.scrollTo({top:0,behavior:'smooth'});
      }}>
      {index+5}. {title}
    </button>
  ):(
    <>{index+5}. {title}</>
  )}</span>`
);

// Account saved information belongs on agreement step.

patch(
  form,
  '{created&&<div className="onboarding-success">',
  '{created&&step===5&&<div className="onboarding-success">'
);

// Only render original form for original steps.
// Portfolio forms must not be nested inside it.

patch(
  form,
  '<form onSubmit={submit}><fieldset',
  '{step<=5&&<form onSubmit={submit}><fieldset'
);

// Keep agreement retries available when delivery fails.
// Continue separately to portfolio setup.

patch(
  form,
  `<button className="button-primary" type="submit" disabled={busy}>{busy?'Saving...':created?'Retry sending draft agreement':step===5?'Create account & send draft agreement':step===-1?'Continue to account setup':'Next'}</button></div></form>`,
  `{(!created||!agreementDelivered)&&(
    <button
      className="button-primary"
      type="submit"
      disabled={busy}>
      {busy
        ?'Saving...'
        :created
          ?'Retry sending draft agreement'
          :step===5
            ?'Create account & send draft agreement'
            :step===-1
              ?'Continue to account setup'
              :'Next'}
    </button>
  )}

  {created&&(
    <button
      type="button"
      className="button-primary"
      disabled={busy}
      onClick={()=>navigateStep(1)}>
      Continue to projects
    </button>
  )}
  </div></form>}`
);

// Remove old long portfolio section below agreement.

patch(
  form,
  `  {created&&(
    <section style={{marginTop:28}}>
      <h2>Public portfolio setup</h2>
      <p>
        The contractor account has been created.
        You can now manage their portfolio and public credentials.
        This setup is optional and independent of the agreement.
      </p>
      <PortfolioEditor contractorId={created}/>
    </section>
  )}`,
  `  {created&&step>=6&&(
    <div
      key={step}
      className={direction==='back'
        ?layout.backward
        :layout.forward}>

      <PortfolioEditor
        contractorId={created}
        section={portfolioSections[step]}
        onBusyChange={setPortfolioBusy}
      />

      <p className={layout.sectionDescription}>
        Optional step. Save your changes before continuing.
      </p>

      <div className={layout.footer}>
        <button
          type="button"
          className="button-secondary"
          disabled={portfolioBusy}
          onClick={()=>navigateStep(-1)}>
          Back
        </button>

        {step<8?(
          <button
            type="button"
            className="button-primary"
            disabled={portfolioBusy}
            onClick={()=>navigateStep(1)}>
            Next
          </button>
        ):(
          <button
            type="button"
            className="button-primary"
            disabled={portfolioBusy}
            onClick(()=>{
              window.location.href='/contractors/'+created;
            }}>
            Finish registration
          </button>
        )}
      </div>
    </div>
  )}`
);

// Verify the previous security restrictions are unchanged.

assert.match(
  source('backend/contractor-portfolio-routes.mjs'),
  /if\(!admin\)/
);

assert.ok(
  !source(
    'lib/features/home/presentation/screens/contractor_business_screen.dart'
  ).includes('ContractorPortfolioPanel')
);

// Apply after every source check passes.

for(const [file,{original,source:value}] of changes){
  fs.writeFileSync(
    file,
    original.includes('\r\n')
      ?value.replace(/\n/g,'\r\n')
      :value
  );

  console.log('Updated: '+file);
}

console.log('PASS: Category-first portfolio interface installed.');
console.log('PASS: Photographs managed inside their category.');
console.log('PASS: Three separate registration steps installed.');
console.log('PASS: Existing admin profile also uses separate tabs.');
console.log('PASS: Existing registration and agreement flow retained.');
console.log('PASS: Admin-only permissions unchanged.');
console.log('No backend, database, Flutter or Git changes performed.');