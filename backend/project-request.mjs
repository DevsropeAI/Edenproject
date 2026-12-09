import {questionSchema,validateQuestionAnswers} from './service-questions.mjs';
import {bookingSchedule} from './booking-schedule.mjs';
import {propertyMeasurements} from './addresses.mjs';
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
export const projectTypes=['Deck building','Fence installation','Hardscaping','Paver installation','Driveway construction','Walkway construction','Retaining wall','Landscaping','Other'];
export const projectServices=['Construction service','Installation','Repair','Maintenance','Other'];
export const projectStatuses=['Ready to hire','Thinking, consultation first','Planning and budgeting','Just researching','Project already in progress'];
export const projectStarts=['As soon as possible','Within a week','Within a month','Within 3 months','Flexible','Within six months','Within a year'];
export function pricingMode(value=process.env.PRICING_MODE??'customer_budget'){
  if(!['customer_budget','calculated_quote'].includes(value))throw new Error('PRICING_MODE must be customer_budget or calculated_quote.');
  return value;
}
export function validateProject(input,{dynamic=false}={}){
  const text=(key,max,min=1)=>{const value=typeof input[key]==='string'?input[key].trim():'';if(value.length<min||value.length>max)fail(400,`Check ${key}: ${min} to ${max} characters required.`);return value;};
  const choice=(key,choices)=>{if(!(dynamic&&typeof input[key]==='string'&&input[key].trim().length>0&&input[key].length<=500)&&!choices.includes(input[key]))fail(400,`Choose a valid ${key}.`);return input[key];};
  const contactName=text('contactName',80,2),contactPhone=text('contactPhone',35);
  if(!/^\+?[0-9][0-9 -]*$/.test(contactPhone)||!/^\d{7,15}$/.test(contactPhone.replace(/[+ -]/g,'')))fail(400,'Enter a phone number with 7 to 15 digits and an optional leading +.');
  // Project type is no longer collected: the booked service already defines it.
  // Project services are no longer collected for the same reason.
  // Older bookings may still hold these two answers; they are simply ignored.
  if(!Number.isSafeInteger(input.estimatedBudgetCents)||input.estimatedBudgetCents<1||input.estimatedBudgetCents>100000000)fail(400,'Enter a CAD budget greater than zero and no more than 1,000,000.00.');
  return {contactName,contactPhone,purpose:text('purpose',500),
    projectStatus:choice('projectStatus',projectStatuses),startTimeframe:choice('startTimeframe',projectStarts),estimatedBudgetCents:input.estimatedBudgetCents,currency:'CAD',additionalComments:text('additionalComments',2000,0)};
}
export function publicProject(details){
  const keys=['pricingMode','schedulePending','questionnaireOnly','purpose','projectStatus','startTimeframe','estimatedBudgetCents','currency','quotationLineItems'];
  return Object.fromEntries(keys.filter(k=>Object.hasOwn(details,k)).map(k=>[k,details[k]]));
}
export function adminProject(details){
  return {...publicProject(details),...Object.fromEntries(['contactName','contactPhone','additionalComments','referencePhoto','questionnaire'].filter(k=>Object.hasOwn(details,k)).map(k=>[k,details[k]]))};
}
export function createRequestStore(db,withPricingColumns){
  return {
    async place(user,input,validated){
      if(user.role!=='customer')fail(403,'Switch to customer mode.');
      if((input.questionnaireOnly!==true&&!Number.isInteger(input.propertyId))||typeof input.service!=='string'||input.service.length>20)fail(400,'Choose a valid property and service.');
      const direct=input.questionnaireOnly===true;
      if(direct&&input.questionnaireVersion===undefined)fail(400,'Complete the service questionnaire.');
      const schedule=direct?{date:new Date().toISOString(),schedulePending:true}:bookingSchedule(input);
      let requestLocation;
      if(direct){
        const location=input.requestLocation;
        if(!location||typeof location.address!=='string'||location.address.trim().length<3||location.address.length>1000||!location.pin||typeof location.pin.latitude!=='number'||!Number.isFinite(location.pin.latitude)||Math.abs(location.pin.latitude)>90||typeof location.pin.longitude!=='number'||!Number.isFinite(location.pin.longitude)||Math.abs(location.pin.longitude)>180)fail(400,'Enter the project address and select its map pin.');
        requestLocation={address:location.address.trim(),pin:{latitude:location.pin.latitude,longitude:location.pin.longitude}};
      }
      let questionnaire;
      if(input.questionnaireVersion!==undefined){
        const schema=await questionSchema(async(sql,...args)=>(await db.execute(sql,args))[0],input.service);
        if(input.questionnaireVersion!==schema.version)fail(409,'The service questions changed. Return to the questions and review them again.');
        questionnaire=validateQuestionAnswers(schema,input.serviceAnswers);
        const addressAnswer=questionnaire.answers.find(answer=>answer.id==='projectAddress');
        if(direct&&addressAnswer&&addressAnswer.value!==requestLocation.address)fail(400,'The project address must match your location answer.');
      }
      const projected={...input};
      if(questionnaire)for(const answer of questionnaire.answers)if(['contactName','contactPhone','purpose','projectStatus','startTimeframe','additionalComments'].includes(answer.id)){const value=Array.isArray(answer.value)?answer.value.join(', '):answer.value;if(value)projected[answer.id]=value;}
      const answers=validateProject(projected,{dynamic:!!questionnaire});
      const bookingType=input.bookingType??'one_time';
      if(!['one_time','long_term'].includes(bookingType))fail(400,'Choose one-time or long-term service.');
      if(!withPricingColumns&&bookingType==='long_term')fail(503,'Long-term requests require the updated booking backend.');
      const c=await db.getConnection();
      try{await c.beginTransaction();
        const [[p]]=direct?[[{id:0,details:{name:'Project location',address:requestLocation.address,pin:requestLocation.pin,size:'',type:'',notes:''}}]]:await c.execute('SELECT * FROM properties WHERE id=? AND owner=?',[input.propertyId,user.id]);
        const [[s]]=await c.execute('SELECT * FROM services WHERE id=? AND active=1',[input.service]);
        if(!p||!s)fail(404,'Property or service unavailable.');
        const property={...(typeof p.details==='string'?JSON.parse(p.details):p.details),id:p.id,...(p.city_id!=null?{cityId:p.city_id}:{})};
        const details={...validated,...schedule,...answers,...(direct?{questionnaireOnly:true,requestKind:'service_request'}:{}),...(questionnaire?{questionnaire}:{}),pricingMode:'customer_budget',bookingType,recurring:false,property,service:s.id,serviceTitle:s.title,total:null};
        const dispatch='pending_admin';
        const [result]=withPricingColumns?await c.execute('INSERT INTO bookings (customer_id,details,service_category,quoted_total_cents,currency,dispatch_status) VALUES (?,?,?,?,?,?)',[user.id,JSON.stringify(details),s.service_category,null,'CAD',dispatch]):await c.execute('INSERT INTO bookings (customer_id,details) VALUES (?,?)',[user.id,JSON.stringify(details)]);
        await c.commit();return {...details,id:result.insertId,status:'searching',version:0,dispatch_status:dispatch};
      }catch(error){await c.rollback();throw error;}finally{c.release();}
    },
    async edit(user,id,input,preview=false){
      if(user.role!=='customer')fail(403,'Switch to customer mode.');
      const c=await db.getConnection();
      try{await c.beginTransaction();
        const [[row]]=await c.execute('SELECT * FROM bookings WHERE id=? AND customer_id=? FOR UPDATE',[id,user.id]);
        if(!row)fail(404,'Booking unavailable.');
        const d=typeof row.details==='string'?JSON.parse(row.details):row.details;
        if(d.pricingMode!=='customer_budget'){await c.rollback();return null;}
        if(row.status!=='searching'||row.contractor_id!=null)fail(409,'Only unaccepted bookings can be edited.');
        const answers=validateProject({...d,...input},{dynamic:!!d.questionnaire});
        if(typeof input.notes!=='string'||input.notes.length>2000||typeof input.propertyNotes!=='string'||input.propertyNotes.length>1000)fail(400,'Check booking and property instructions.');
        const schedule=bookingSchedule(input);
        const overrides={...(d.propertyOverrides??{}),notes:input.propertyNotes.trim(),measurements:propertyMeasurements(input.measurements,d.property.measurements)};
        const next={...d,...answers,...schedule,notes:input.notes.trim(),property:{...d.property,...overrides},propertyOverrides:overrides};
        if (next.customerQuotation) next.customerQuotation={...next.customerQuotation,status:'superseded',supersededAt:new Date().toISOString()};
        if(preview){await c.commit();return {totalCents:null,estimatedBudgetCents:answers.estimatedBudgetCents,currency:'CAD'};}
        const [r]=await c.execute("UPDATE bookings SET details=?,version=version+1 WHERE id=? AND version=? AND status='searching' AND contractor_id IS NULL",[JSON.stringify(next),id,row.version]);
        if(!r.affectedRows)fail(409,'The booking changed. Refresh and try again.');
        await c.commit();return {...next,id,status:row.status,version:row.version+1};
      }catch(error){await c.rollback();throw error;}finally{c.release();}
    }
  };
}
