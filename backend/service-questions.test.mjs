import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultQuestions,validateQuestions,validateQuestionAnswers,questionSchema,saveQuestions} from './service-questions.mjs';
import {publicProject,adminProject} from './project-request.mjs';
test('default questionnaire contains reference questions, radio, checkboxes and text',()=>{
  assert.equal(validateQuestions(defaultQuestions).length,14);
  assert.ok(defaultQuestions.some(q=>q.type==='checkbox'));
  assert.ok(defaultQuestions.some(q=>q.id==='contactEmail'));
});
test('question editor rejects duplicate IDs, empty titles and invalid choices',()=>{
  for(const questions of [[defaultQuestions[0],defaultQuestions[0]],[{...defaultQuestions[0],label:''}],[{...defaultQuestions[1],options:['same','same']}],[{...defaultQuestions[1],type:'html'}]])
    assert.throws(()=>validateQuestions(questions),{status:400});
});
test('answers are validated against server questions and saved with immutable labels',()=>{
  const schema={version:4,questions:[{id:'scope',label:'Work needed?',type:'checkbox',required:true,options:['Repair','Build']}]};
  const saved=validateQuestionAnswers(schema,{scope:['Repair','Build']});
  assert.equal(saved.version,4);assert.equal(saved.answers[0].label,'Work needed?');
  for(const answers of [{scope:[]},{scope:['Anything']},{scope:['Build','Build']},{scope:'Build'},{scope:['Build'],unknown:'extra'}])assert.throws(()=>validateQuestionAnswers(schema,answers),{status:400});
  schema.questions[0].label='Changed later';assert.equal(saved.answers[0].label,'Work needed?');
});
test('question snapshots never leak through the pre-acceptance projection',()=>{
  const details={questionnaire:{version:1,answers:[{id:'contactEmail',value:'sample@example.test'}]}};
  assert.equal(publicProject(details).questionnaire,undefined);
  assert.deepEqual(adminProject(details).questionnaire,details.questionnaire);
});
test('missing migration allows defaults to load but blocks saving',async()=>{
  const run=async sql=>{if(sql.startsWith('SELECT id'))return [{id:'snow',title:'Snow Removal'}];throw Object.assign(new Error(),{code:'ER_NO_SUCH_TABLE'});};
  assert.equal((await questionSchema(run,'snow')).editable,false);
  await assert.rejects(saveQuestions(run,'snow',{version:0,questions:[]}),{status:503});
});
test('stale editor saves cannot overwrite a newer questionnaire',async()=>{
  const run=async sql=>sql.startsWith('SELECT id')?[{id:'snow'}]:[{version:3,questions:[]}];
  await assert.rejects(saveQuestions(run,'snow',{version:2,questions:[]}),{status:409});
});

test('new submissions snapshot answers and derive core description from the validated schema',async()=>{
  const {createRequestStore}=await import('./project-request.mjs');
  let saved;
  const connection={beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>{},release(){},execute:async(sql,args)=>{
    if(sql.startsWith('SELECT * FROM properties'))return [[{id:1,details:{name:'Sample home',address:'Invented address'}}]];
    if(sql.startsWith('SELECT * FROM services'))return [[{id:'sample',title:'Sample service',service_category:'small'}]];
    if(sql.startsWith('INSERT INTO bookings')){saved=JSON.parse(args[1]);return [{insertId:99}];}
    assert.fail(sql);
  }};
  const db={getConnection:async()=>connection,execute:async(sql)=>sql.startsWith('SELECT id')?[[{id:'sample',title:'Sample service'}]]:[[{version:2,questions:[{id:'purpose',label:'Describe the work',type:'text',required:true,options:[]}]}]]};
  const store=createRequestStore(db,true);
  const input={propertyId:1,service:'sample',scheduledDate:new Date(Date.now()+86400000).toISOString().slice(0,10),utcOffsetMinutes:0,contactName:'Example Customer',contactPhone:'+1 202-555-0123',estimatedBudgetCents:25000,purpose:'Untrusted duplicate',projectStatus:'Ready to hire',startTimeframe:'Flexible',additionalComments:'',questionnaireVersion:2,serviceAnswers:{purpose:'Validated answer'}};
  await store.place({role:'customer',id:'sample-owner'},input,{});
  assert.equal(saved.purpose,'Validated answer');
  assert.equal(saved.questionnaire.answers[0].label,'Describe the work');
  assert.equal(saved.dispatch_status,undefined);
  assert.equal(saved.total,null);
  await assert.rejects(store.place({role:'customer',id:'sample-owner'},{...input,questionnaireVersion:1},{}),{status:409});
});

test('questionnaire-only requests need no saved property or service date and retain the selected pin',async()=>{
  const {createRequestStore}=await import('./project-request.mjs');let saved;
  const connection={beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>{},release(){},execute:async(sql,args)=>{
    if(sql.includes('FROM properties'))assert.fail('Direct requests must not read saved properties.');
    if(sql.startsWith('SELECT * FROM services'))return [[{id:'sample',title:'Sample service',service_category:'small'}]];
    if(sql.startsWith('INSERT INTO bookings')){saved=JSON.parse(args[1]);return [{insertId:102}];}assert.fail(sql);
  }};
  const db={getConnection:async()=>connection,execute:async sql=>sql.startsWith('SELECT id')?[[{id:'sample',title:'Sample service'}]]:[[{version:1,questions:[]}]]};
  const input={questionnaireOnly:true,service:'sample',questionnaireVersion:1,serviceAnswers:{},contactName:'Example Customer',contactPhone:'+1 202-555-0123',purpose:'Not provided',projectStatus:'Ready to hire',startTimeframe:'Flexible',estimatedBudgetCents:20000,additionalComments:'',requestLocation:{address:'Invented project address',pin:{latitude:31.52,longitude:74.35}}};
  await createRequestStore(db,true).place({role:'customer',id:'sample-owner'},input,{});
  assert.equal(saved.schedulePending,true);assert.equal(saved.scheduledDate,undefined);
  assert.equal(saved.property.id,0);assert.equal(saved.property.address,'Invented project address');assert.deepEqual(saved.property.pin,input.requestLocation.pin);
  for(const requestLocation of [undefined,{address:'x',pin:{latitude:31,longitude:74}},{address:'Valid address',pin:{latitude:91,longitude:74}},{address:'Valid address',pin:{latitude:31,longitude:Infinity}}])await assert.rejects(createRequestStore(db,true).place({role:'customer',id:'sample-owner'},{...input,requestLocation},{}),{status:400});
});
