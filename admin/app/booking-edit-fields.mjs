// Pure form conversion shared with tests. No price calculation or payment data.
export function bookingEditPatch(form,original){
  const patch={};
  for(const key of ['contactName','contactPhone','purpose','projectStatus','startTimeframe','additionalComments','notes','scheduledDate']){
    const value=form.get(key);
    if(typeof value==='string'&&(value!==''||original[key]!=null)&&value!==(original[key]??''))patch[key]=value;
  }
  if(patch.scheduledDate)patch.utcOffsetMinutes=-new Date().getTimezoneOffset();
  if(original.pricingMode==='customer_budget'){
    const value=form.get('budget');
    if(typeof value!=='string'||!/^\d{1,7}(?:\.\d{1,2})?$/.test(value))throw new Error('Enter a valid CAD budget with up to two decimals.');
    const [whole,fraction='']=value.split('.'),cents=Number(whole)*100+Number(fraction.padEnd(2,'0'));
    if(cents<1||cents>100000000)throw new Error('Budget must be CAD 0.01 to 1,000,000.00.');
    if(cents!==original.estimatedBudgetCents)patch.estimatedBudgetCents=cents;
  }
  const p={};
  for(const key of ['name','address','type','size','notes']){
    const value=form.get('property.'+key);
    if(typeof value==='string'&&value!==(original.property?.[key]??''))p[key]=value;
  }
  const measurements={driveway:form.get('driveway'),walkway:form.get('walkway'),frontYard:form.get('frontYard')==='on',backyard:form.get('backyard')==='on',frontYardSize:form.get('frontYardSize')??'',backyardSize:form.get('backyardSize')??''};
  if(measurements.driveway&&measurements.walkway&&Object.keys(measurements).some(k=>measurements[k]!==original.property?.measurements?.[k]))p.measurements=measurements;
  const lat=form.get('latitude'),lng=form.get('longitude');
  if(lat!==null&&lng!==null){
    if((lat==='')!==(lng===''))throw new Error('Enter both latitude and longitude, or leave both empty.');
    const pin=lat===''?null:{latitude:Number(lat),longitude:Number(lng)};
    if(pin&&(!Number.isFinite(pin.latitude)||!Number.isFinite(pin.longitude)||Math.abs(pin.latitude)>90||Math.abs(pin.longitude)>180))throw new Error('Check the property coordinates.');
    if(JSON.stringify(pin)!==JSON.stringify(original.property?.pin??null))p.pin=pin;
  }
  if(Object.keys(p).length)patch.property=p;
  return patch;
}
