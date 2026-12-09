export default function ProjectAnswers({data={}}){
  const fields={contactName:'Contact name',contactPhone:'Phone',projectType:'Project type',projectTypeOther:'Other project type',purpose:'Purpose',projectServices:'Services requested',projectStatus:'Project status',startTimeframe:'Start timeframe',additionalComments:'Additional comments'};
  return <div className="request-instructions"><dl className="request-facts">
    {Object.entries(fields).filter(([key])=>key!=='projectTypeOther'||data.projectType==='Other').map(([key,label])=><div key={key}><dt>{label}</dt><dd>{Array.isArray(data[key])?data[key].join(', '):data[key]||'Not provided'}</dd></div>)}
    {data.pricingMode==='customer_budget'&&<div><dt>Customer budget</dt><dd>{Number.isSafeInteger(data.estimatedBudgetCents)?`CAD ${(data.estimatedBudgetCents/100).toFixed(2)}`:'Not provided'}</dd></div>}
    {data.scheduledDate&&<div><dt>Service date</dt><dd>{data.scheduledDate.slice(0,10)}</dd></div>}
    {data.property?.address&&<div><dt>Address</dt><dd>{data.property.address}</dd></div>}
    {data.notes&&<div><dt>Instructions</dt><dd>{data.notes}</dd></div>}
  </dl>
  {data.questionnaire?.answers?.length>0&&<section><h4>Service questions</h4><dl className="request-facts">{data.questionnaire.answers.map(answer=><div key={answer.id}><dt>{answer.label}</dt><dd>{Array.isArray(answer.value)?answer.value.join(', '):answer.value||'Not provided'}</dd></div>)}</dl></section>}
  {data.contactPhone&&<a href={'tel:'+data.contactPhone.replace(/[ -]/g,'')}>Call customer</a>}
  {data.referencePhoto&&<img className="map-detail__photo" alt="Request reference" src={'data:image/jpeg;base64,'+data.referencePhoto}/>}
  {data.property?.photo&&<img className="map-detail__photo" alt="Property" src={'data:image/jpeg;base64,'+data.property.photo}/>}
  </div>;
}
