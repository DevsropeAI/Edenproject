import {randomUUID} from 'node:crypto';
import {bookingSchedule} from './booking-schedule.mjs';
import {propertyMeasurements} from './addresses.mjs';
import {projectStatuses,projectStarts} from './project-request.mjs';
import {image} from './marketplace.mjs';
import {applyAdminPatch,finishAdminUpdate} from './booking-update-data.mjs';
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
const parse=value=>typeof value==='string'?JSON.parse(value):value;
const editable=['contactName','contactPhone','purpose','projectStatus','startTimeframe','estimatedBudgetCents','additionalComments','notes','scheduledDate','utcOffsetMinutes','referencePhoto','property'];
export async function validateAdminPatch(input,details,c){
  if(!input||typeof input!=='object'||Array.isArray(input)||!Object.keys(input).length||Object.keys(input).some(key=>!editable.includes(key)))fail(400,'Choose valid request fields to edit.');
  const patch={};
  for(const [key,max,min] of [['contactName',80,2],['contactPhone',35,1],['purpose',500,1],['additionalComments',2000,0],['notes',2000,0]]){
    if(!Object.hasOwn(input,key))continue;
    if(typeof input[key]!=='string'||input[key].trim().length<min||input[key].length>max)fail(400,'Check '+key+'.');
    patch[key]=input[key].trim();
  }
  if(patch.contactPhone!=null&&(!/^\+?[0-9][0-9 -]*$/.test(patch.contactPhone)||!/^\d{7,15}$/.test(patch.contactPhone.replace(/[+ -]/g,''))))fail(400,'Enter a phone number with 7 to 15 digits.');
  for(const [key,choices] of [['projectStatus',projectStatuses],['startTimeframe',projectStarts]])if(Object.hasOwn(input,key)){
    if(!choices.includes(input[key]))fail(400,'Choose a valid '+key+'.');patch[key]=input[key];
  }
  if(Object.hasOwn(input,'estimatedBudgetCents')){
    if(details.pricingMode!=='customer_budget')fail(409,'Historical calculated totals cannot be changed here.');
    if(!Number.isSafeInteger(input.estimatedBudgetCents)||input.estimatedBudgetCents<1||input.estimatedBudgetCents>100000000)fail(400,'Enter a CAD budget between 0.01 and 1,000,000.00.');
    patch.estimatedBudgetCents=input.estimatedBudgetCents;
  }
  if(Object.hasOwn(input,'scheduledDate')&&input.scheduledDate!==(details.scheduledDate??details.date?.slice(0,10))){Object.assign(patch,bookingSchedule({scheduledDate:input.scheduledDate,utcOffsetMinutes:input.utcOffsetMinutes??0}));}
  if(Object.hasOwn(input,'referencePhoto'))patch.referencePhoto=image(input.referencePhoto);
  if(Object.hasOwn(input,'property')){
    const p=input.property;
    if(!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).some(k=>!['name','address','type','size','notes','measurements','pin','photo'].includes(k)))fail(400,'Check property details.');
    const result={};
    for(const [key,max,min] of [['name',120,1],['address',250,1],['size',50,1],['notes',1000,0]])if(Object.hasOwn(p,key)){
      if(typeof p[key]!=='string'||p[key].trim().length<min||p[key].length>max)fail(400,'Check property '+key+'.');result[key]=p[key].trim();
    }
    if(Object.hasOwn(p,'type')){if(!['House','Apartment','Commercial'].includes(p.type))fail(400,'Choose a property type.');result.type=p.type;}
    if(Object.hasOwn(p,'measurements')){if(!p.measurements||typeof p.measurements!=='object'||Array.isArray(p.measurements))fail(400,'Check property measurements.');result.measurements=propertyMeasurements({...details.property?.measurements,...p.measurements});}
    if(Object.hasOwn(p,'photo'))result.photo=image(p.photo);
    if(Object.hasOwn(p,'pin')){
      if(p.pin==null)result.pin=null;
      else{const {latitude,longitude}=p.pin;if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||Math.abs(latitude)>90||Math.abs(longitude)>180)fail(400,'Check property coordinates.');result.pin={latitude,longitude};}
    }
    if(Object.keys(result).length)patch.property=result;
  }
  // Remove fields that have not changed; submitting an unchanged form is harmless.
  for(const key of Object.keys(patch)){
    if(key==='property'){for(const k of Object.keys(patch.property))if(JSON.stringify(patch.property[k])===JSON.stringify(details.property?.[k]))delete patch.property[k];if(!Object.keys(patch.property).length)delete patch.property;}
    else if(JSON.stringify(patch[key])===JSON.stringify(details[key]))delete patch[key];
  }
  return patch;
}

function editedDetails(row,details,patch){
  if(!Object.keys(patch).length)return {next:{...details},update:null};
  const number=(details.adminRevisionNumber??0)+1;
  const update={id:randomUUID(),number,status:row.contractor_id?'pending':'applied',createdAt:new Date().toISOString(),...(row.contractor_id?{contractorId:row.contractor_id,patch}:{fields:Object.keys(patch)})};
  let next=row.contractor_id?{...details}:applyAdminPatch(details,patch);
  if(details.adminUpdate?.status==='pending')next=finishAdminUpdate(next,'superseded');
  return {next:{...next,adminRevisionNumber:number,adminUpdate:update,adminUpdateReads:{}},update};
}

export function createAdminBookingUpdates(db){
  return {
    async completeReview(id,body){
      if(!Number.isSafeInteger(body.version)||body.version<0)fail(400,'Refresh this request before reviewing.');
      const c=await db.getConnection();
      try{await c.beginTransaction();
        const [[row]]=await c.execute('SELECT * FROM bookings WHERE id=? FOR UPDATE',[id]);
        if(!row)fail(404,'Booking unavailable.');
        const details=parse(row.details);
        if(details.bookingType==='long_term')fail(409,'Long-term requests use admin assignment.');
        if(details.adminOneTimeReview?.reviewed===true){await c.commit();return {status:'reviewed',version:row.version};}
        if(row.version!==body.version)fail(409,'This job changed. Refresh before approving the review.');
        const input=body.patch??{};
        if(!input||typeof input!=='object'||Array.isArray(input))fail(400,'Check the request changes.');
        if((['completed','cancelled'].includes(row.status)||details.customerDeleted)&&Object.keys(input).length)fail(409,'This job is read-only. Approve its review without editing.');
        const patch=Object.keys(input).length?await validateAdminPatch(input,details,c):{};
        const {next,update}=editedDetails(row,details,patch);
        next.adminOneTimeReview={reviewed:true,reviewedAt:new Date().toISOString()};
        const [result]=await c.execute('UPDATE bookings SET details=?,version=version+1 WHERE id=? AND version=?',[JSON.stringify(next),id,row.version]);
        if(!result.affectedRows)fail(409,'This job changed. Refresh and try again.');
        await c.commit();return {status:'reviewed',proposalStatus:update?.status??null,version:row.version+1};
      }catch(error){await c.rollback();throw error;}finally{c.release();}
    },
    // Invoked only after the admin-key check in server.mjs.
    async edit(id,body){
      if(!Number.isSafeInteger(body.version)||body.version<0)fail(400,'Refresh this request before editing.');
      const c=await db.getConnection();
      try{await c.beginTransaction();
        const [[row]]=await c.execute('SELECT * FROM bookings WHERE id=? FOR UPDATE',[id]);
        if(!row)fail(404,'Booking unavailable.');
        const details=parse(row.details);
        if(['completed','cancelled'].includes(row.status)||details.customerDeleted)fail(409,'Completed or cancelled jobs are read-only.');
        if(row.version!==body.version)fail(409,'This job changed. Refresh and review the latest details.');
        const patch=await validateAdminPatch(body.patch,details,c);
        if(!Object.keys(patch).length){await c.commit();return {status:'unchanged',version:row.version};}
        const {next,update}=editedDetails(row,details,patch);
        const [result]=await c.execute('UPDATE bookings SET details=?,version=version+1 WHERE id=? AND version=?',[JSON.stringify(next),id,row.version]);
        if(!result.affectedRows)fail(409,'This job changed. Refresh and try again.');
        await c.commit();return {status:update.status,revisionId:update.id,version:row.version+1};
      }catch(error){await c.rollback();throw error;}finally{c.release();}
    },
    async review(user,id,body){
      if(user.role!=='contractor')fail(403,'Contractor access required.');
      if(!['approve','reject'].includes(body.decision)||typeof body.revisionId!=='string'||body.revisionId.length>64)fail(400,'Choose approve or reject for the displayed update.');
      const c=await db.getConnection();
      try{await c.beginTransaction();
        const [[row]]=await c.execute('SELECT * FROM bookings WHERE id=? FOR UPDATE',[id]);
        if(!row||row.contractor_id!==user.id)fail(404,'Assigned booking unavailable.');
        if(['completed','cancelled','searching'].includes(row.status))fail(409,'This update is no longer available for review.');
        const details=parse(row.details),update=details.adminUpdate;
        if(update?.status!=='pending'||update.id!==body.revisionId||update.contractorId!==user.id)fail(409,'This update changed or was already reviewed. Refresh the job.');
        let next=finishAdminUpdate(details,body.decision==='approve'?'approved':'rejected',true);
        next.adminUpdateReads={...(next.adminUpdateReads??{}),[user.id]:update.id};
        let status=row.status,contractor=row.contractor_id,dispatch=row.dispatch_status;
        if(body.decision==='reject'){
          next.assignmentHistory=[...(next.assignmentHistory??[]),{contractorId:user.id,status:row.status,at:new Date().toISOString(),before:next.before??null,after:next.after??null,messages:next.messages??[],chatRead:next.chatRead??{}}];
          next.releasedBy=[...new Set([...(next.releasedBy??[]),user.id])];next.messages=[];next.chatRead={};next.before=null;next.after=null;
          next.customerNotices=[...(next.customerNotices??[]).slice(-49),{status:'searching',version:row.version+1,at:new Date().toISOString()}];
          status='searching';contractor=null;dispatch=next.bookingType==='long_term'?'pending_admin':'open';
        }
        const [result]=await c.execute(`UPDATE bookings SET details=?,status=?,contractor_id=?,dispatch_status=?,version=version+1${body.decision==='reject'?', assigned_contractor_id=NULL,assigned_at=NULL':''} WHERE id=? AND version=?`,[JSON.stringify(next),status,contractor,dispatch,id,row.version]);
        if(!result.affectedRows)fail(409,'This job changed. Refresh and try again.');
        if(body.decision==='reject')await c.execute('DELETE FROM booking_locations WHERE booking_id=?',[id]);
        await c.commit();return {status:body.decision==='approve'?'approved':'rejected',released:body.decision==='reject',version:row.version+1};
      }catch(error){await c.rollback();throw error;}finally{c.release();}
    }
  };
}
