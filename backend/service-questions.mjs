const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
const q=(id,label,type='text',options=[],required=true)=>({id,label,type,options,required});
export const defaultQuestions=[
  q('postcode','Please confirm your project postal code'),
  q('purpose','What is the purpose of this project?','checkbox',['Renovate entire home','Renovate a few rooms','Renovate one room','Reconfigure the current floor plan','Renovation as part of home extension','Other']),
  q('designBuild','Do you need a professional to design your project, build it, or both?','checkbox',['Design','Build']),
  q('rooms','What type of room(s) do you want to renovate?','checkbox',['Kitchen','Bathroom','Bedroom','Dining room','Living room','Home office','Conservatory','Garage','Entrance','Other']),
  q('squareFootage','What is the estimated square footage of this renovation?','radio',['Less than 300 square feet','300–500 sq ft','500–1,000 sq ft','1,000–2,000 sq ft','2,000–3,000 sq ft','3,000–4,000 sq ft','More than 4,000 sq ft']),
  q('projectStatus','What is the current status of this project?','radio',['Planning and budgeting','Ready to hire','Project already in progress','Thinking, consultation first','Just researching']),
  q('propertyType','What type of property is this?','radio',['Apartment','Terraced house','Semi-detached house','Detached house','Bungalow','Commercial','Other']),
  q('historical','Is this a historical structure?','radio',['Yes','No']),
  q('startTimeframe','When do you want the project to start? This refers to when the work will begin, not preliminary conversations.','radio',['As soon as possible','Within a week','Within a month','Within 3 months','Within six months','Within a year','Flexible']),
  q('priority','For this project, what is more important to you — price or quality?','radio',['I want to minimise costs','Low-to-mid price and quality','Mid-to-high price and quality','I want the best results']),
  q('additionalComments','Anything else a professional should know to provide the best service to you?','text',[],false),
  q('contactName','Tell us your name'),
  q('contactEmail','Enter your preferred email address'),
  q('projectAddress','What is your project address?'),
];
export function validateQuestions(value){
  if(!Array.isArray(value)||value.length>40)fail(400,'Use no more than 40 questions.');
  const ids=new Set();
  return value.map(item=>{
    if(!item||typeof item.id!=='string'||!/^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(item.id)||ids.has(item.id))fail(400,'Question IDs must be unique.');
    ids.add(item.id);
    if(['budget','contactPhone'].includes(item.id))fail(400,'Budget and phone are required system steps.');
    if(['contactName','contactEmail','projectAddress'].includes(item.id)&&item.type!=='text')fail(400,'Contact questions must use text answers.');
    if(typeof item.label!=='string'||!item.label.trim()||item.label.length>500)fail(400,'Each question needs a title up to 500 characters.');
    if(!['text','radio','checkbox'].includes(item.type)||typeof item.required!=='boolean')fail(400,'Choose text, radio or checkboxes.');
    const options=item.type==='text'?[]:item.options;
    if(!Array.isArray(options)||options.length>30||item.type!=='text'&&options.length<2||options.some(x=>typeof x!=='string'||!x.trim()||x.length>150)||new Set(options.map(x=>x.trim())).size!==options.length)fail(400,'Choice questions need 2 to 30 unique options.');
    return {id:item.id,label:item.label.trim(),type:item.type,required:item.required,options:options.map(x=>x.trim())};
  });
}
export function validateQuestionAnswers(schema,input){
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(id=>!schema.questions.some(q=>q.id===id)))fail(400,'Check the service answers.');
  const answers=schema.questions.map(question=>{
    let value=input[question.id]??(question.type==='checkbox'?[]:'');
    if(question.type==='checkbox'){
      if(!Array.isArray(value)||value.length>30||new Set(value).size!==value.length||value.some(x=>!question.options.includes(x)))fail(400,'Check '+question.label);
    }else{
      if(typeof value!=='string'||value.length>2000)fail(400,'Check '+question.label);
      value=value.trim();
      if(question.type==='radio'&&value&&!question.options.includes(value))fail(400,'Choose an option for '+question.label);
    }
    if(question.required&&!value.length)fail(400,'Please answer: '+question.label);
    if(question.id==='contactEmail'&&value&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))fail(400,'Enter a valid email address.');
    return {id:question.id,label:question.label,type:question.type,value};
  });
  return {version:schema.version,answers};
}
export async function questionSchema(run,id){
  const [service]=await run('SELECT id,title FROM services WHERE id=?',id);
  if(!service)fail(404,'Service unavailable.');
  let rows;
  try{rows=await run('SELECT version,questions FROM service_questionnaires WHERE service_id=?',id);}
  catch(error){if(error.code==='ER_NO_SUCH_TABLE')return {service,version:0,questions:defaultQuestions,editable:false};throw error;}
  const row=rows[0];
  return {service,editable:true,version:row?.version??0,questions:row?typeof row.questions==='string'?JSON.parse(row.questions):row.questions:defaultQuestions};
}
export async function saveQuestions(run,id,body){
  const current=await questionSchema(run,id);
  if(!current.editable)fail(503,'Question editing requires database migration 007.');
  if(!Number.isInteger(body.version)||body.version!==current.version)fail(409,'Questions changed. Reload before saving.');
  const questions=validateQuestions(body.questions);
  if(!current.version){
    try{await run('INSERT INTO service_questionnaires (service_id,version,questions) VALUES (?,1,?)',id,JSON.stringify(questions));}
    catch(error){if(error.code==='ER_DUP_ENTRY')fail(409,'Questions changed. Reload before saving.');throw error;}
  }else{
    const result=await run('UPDATE service_questionnaires SET questions=?,version=version+1 WHERE service_id=? AND version=?',JSON.stringify(questions),id,body.version);
    if(!result.affectedRows)fail(409,'Questions changed. Reload before saving.');
  }
  return {saved:true,version:current.version+1};
}
