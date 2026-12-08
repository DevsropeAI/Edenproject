import { updateStatus, createService, dispatchJob, saveServiceCategory } from './actions';
import { DocumentPreview } from './document-preview';
import MarketplaceMap from './marketplace-map';
import ProjectAnswers from './project-answers';
import BookingEditor from './booking-editor';
import ContractorActivity from './contractor-activity';
import ReviewQueueItem from './review-queue-item';
import LiveJourneyAlerts from './live-journey-alerts';
import QuotationAlerts from './quotation-alerts';
import RequestPanelRefresh from './request-panel-refresh';
import AssignmentEmailStatus from './assignment-email-status';
import {AdminNotificationRoot,AdminNotificationBell,MenuNoticeBadge} from './admin-notifications';
import {setWalkingAccess} from './walking-actions';

const statuses = {
  Customers: ['Active', 'Blocked'],
  Contractors: ['Active', 'Blocked'],
  Support: ['Open', 'In review', 'Resolved'],
  Services: ['Active', 'Inactive'],
  Verification: ['Pending', 'Approved', 'Rejected'],
};

function Record({ section, search, record,services,serviceCategories }) {
  const types = { Support: 'support', Services: 'services', Verification: 'verification', Payments: 'payments' };

  const refundOptions = record.status === 'refund_requested' ? ['Approve refund', 'Decline refund']
    : record.status === 'refund_processing' ? ['Approve refund'] : [];
  const options = section === 'Payments' ? refundOptions : statuses[section];
  const requestSection=['Orders','OneTimeJobs'].includes(section);
  const canCancel = requestSection && !['completed', 'cancelled'].includes(record.status);

  return (
    <article className={`record${requestSection?' record--order':''}${section==='Services'?' record--service':''}`} id={'record-'+record.id}>
      <div><h3>{record.title}</h3><p>{record.detail}</p>{requestSection&&<p>{record.bookingType==='long_term'?'Long-term request':'One-time job'}{record.request?.adminUpdate?.status==='pending'?' · Contractor review pending':''}</p>}</div>
      {requestSection&&record.request&&<details open={section==='OneTimeJobs'||undefined}><summary>Request details</summary><ProjectAnswers data={record.request}/><BookingEditor key={`${record.id}-${record.version}`} record={record} services={services} reviewQueue={section==='OneTimeJobs'}/></details>}
      {section==='Orders'&&<AssignmentEmailStatus record={record}/>}
      {section === 'Verification' && <DocumentPreview record={record} />}
      {section==='Contractors'&&<ContractorActivity record={record}/>}
      {section==='Contractors'&&<form action={setWalkingAccess.bind(null,record.id)} className="walking-access">
        <input type="hidden" name="enabled" value={String(!record.doorToDoorEnabled)}/>
        <button type="submit" role="switch" aria-checked={Boolean(record.doorToDoorEnabled)} aria-label={`Door-to-door access for ${record.title}`}>
          Door-to-door <span>{record.doorToDoorEnabled?'Enabled':'Disabled'}</span>
        </button>
      </form>}
      {canCancel ? (
        <form action={updateStatus.bind(null, section, search)} className="record-actions">
          <span>{record.status}</span>
          <input type="hidden" name="type" value="orders" />
          <input type="hidden" name="id" value={record.id} />
          <input type="hidden" name="status" value="cancelled" />
          <button type="submit">Cancel booking</button>
        </form>
      ) : options?.length ? (
        <form action={updateStatus.bind(null, section, search)} className="record-actions">
          <input type="hidden" name="type" value={types[section] ?? 'accounts'} />
          {section === 'Services' && <ServiceFields record={record} categories={serviceCategories} />}
          {section === 'Services' && <label>Price (CAD) <input name="price" type="number" min="1" max="10000" step="0.01" required defaultValue={record.priceCents / 100} /></label>}
          <input type="hidden" name="id" value={record.id} />
          <label className={section==='Services'?'service-status':'record-status'}>{section==='Services'&&<span>Status</span>}<select key={record.status} name="status" aria-label={'Status for ' + record.title} defaultValue={section === 'Payments' ? options[0] : record.status}>
            {options.map(status => <option key={status} disabled={status === 'Pending'}>{status}</option>)}
          </select></label>
          <button type="submit" disabled={section === 'Verification' && !record.complete}>Save</button>
        </form>
      ) : <span>{record.status}</span>}
    </article>
  );
}

export function Dashboard({ data, section, search, result, mapData, mapError, mapKey, mapId, serviceCategories, deliveryStatus }) {
  const query = search.trim().toLowerCase();
  const records = data[section].filter(({ title, detail, status }) =>
    [title, detail, status].some(value => value.toLowerCase().includes(query)),
  );
  const metrics = [
    ['Orders', data.Orders.length],
    ['Customers', data.Customers.length],
    ['Contractors', data.Contractors.length],
    ['Open support requests', data.Support.filter(ticket => ticket.status !== 'Resolved').length],
    ['Long-term requests', data.LongTermJobs?.length ?? 0],
  ];

  return (
    <AdminNotificationRoot key={section+':'+search} section={section} targets={records.map(record=>String(record.id))}><div className="shell">
      <RequestPanelRefresh section={section}/>
      <aside>
        <a className="brand" href="/">Quality Copilot <span>Admin</span></a>
        <nav aria-label="Operations">
          {Object.keys(data).map(name => (
            <a key={name} href={'/?section=' + encodeURIComponent(name)} aria-current={name === section ? 'page' : undefined}>
              {name === 'LongTermJobs' ? 'Long-term requests' : name==='OneTimeJobs'?'One-time requests':name}
              <MenuNoticeBadge section={name}/>
            </a>
          ))}
        </nav>
      </aside>
      <main>
        <header className="admin-topbar"><h1>Marketplace operations</h1><AdminNotificationBell/></header>
        <LiveJourneyAlerts/>
        <QuotationAlerts/>
        <section className="metrics" aria-label="Marketplace metrics">
          {metrics.map(([label, count]) => <article key={label}><span>{label}</span><strong>{count}</strong></article>)}
        </section>
        <section className="records">
          <div className="toolbar">
            <h2>{section === 'LongTermJobs' ? 'Long-term requests' : section==='OneTimeJobs'?'One-time requests':section}</h2>
            {section==='Contractors'&&<a className="button-primary" href="/contractors/new">Add contractor</a>}
            {section==='OneTimeJobs'&&<p>Review requests, send quotations for customer approval, then assign a contractor. Requests leave this queue only on assignment.</p>}
            {section!=='Map'&&<form action="/" method="get" className="record-actions">
              <input type="hidden" name="section" value={section} />
              <label>Search <input key={section + ':' + search} type="search" name="search" defaultValue={search} /></label>
              <button type="submit">Search</button>
            </form>}
          </div>
          {result === 'saved' && <p role="status">Saved.</p>}
          {result==='saved'&&deliveryStatus&&<p role="status">{deliveryStatus==='sent'?'The contractor assignment email was sent.':deliveryStatus==='superseded'?'The job assignment has already progressed.':'The contractor was assigned, but the assignment email was not delivered. You can retry it below.'}</p>}
          {result === 'error' && <p role="alert">Could not save. Check the record and try again.</p>}
          {section === 'Services' && <>
            {serviceCategories ? <details className="service-create category-manager"><summary>Manage categories</summary>
              <form action={saveServiceCategory} className="record-actions"><label>Category name<input name="name" minLength={2} maxLength={80} required placeholder="For example, Outdoor & Garden"/></label><button type="submit">Add category</button></form>
              {serviceCategories.map(category=><form key={category.id} action={saveServiceCategory} className="record-actions"><input type="hidden" name="categoryId" value={category.id}/><label>Category name<input name="name" minLength={2} maxLength={80} required defaultValue={category.name}/></label><button type="submit">Save category</button></form>)}
              {!serviceCategories.length && <p>Create a category, then assign services to it below.</p>}
            </details> : <p>Categories will be available after database migration 005.</p>}
          <details className="service-create"><summary>Add service</summary>
            <p>Active services appear in customer booking and contractor service selection.</p>
            <form action={createService} className="service-fields"><ServiceFields categories={serviceCategories}/><label>Base price (CAD)<input name="price" type="number" min="1" max="10000" step="0.01" required /></label><label>Status<select name="status"><option>Active</option><option>Inactive</option></select></label><button type="submit">Create service</button></form>
          </details></>}
          {section==='Map'&&mapData&&<MarketplaceMap data={mapData} search={search} contractors={data.Contractors} mapKey={mapKey} mapId={mapId}/>}
          {section==='Map'&&mapError&&<p role="alert">Could not load the map. Check that the backend is running, then <a href="/?section=Map">try again</a>.</p>}
          {section!=='Map'&&!records.length && <p>No matching records.</p>}
          {['LongTermJobs','OneTimeJobs'].includes(section) ? records.map(record => <LongTermRequest key={record.id} record={section==='OneTimeJobs'?{...record.request,id:record.id,title:record.title,version:record.version,status:record.status,detail:record.detail,address:record.request?.property?.address,customerQuotation:record.customerQuotation}:record} contractors={data.Contractors} services={data.Services} section={section} search={search}/>) : records.map(record=><Record key={section+record.id} section={section} search={search} record={record} services={data.Services} serviceCategories={serviceCategories}/>)}
        </section>
      </main>
    </div></AdminNotificationRoot>
  );
}




function ServiceFields({record,categories}) {
  return <div className="service-fields service-fields--identity">
    <label>Service name<input name="title" maxLength={80} required defaultValue={record?.title ?? ''}/></label>
    {categories && <label>Category<select name="categoryId" defaultValue={record?.categoryId ?? ''}><option value="">Other services</option>{categories.map(category=><option key={category.id} value={category.id}>{category.name}</option>)}</select></label>}

  </div>;
}

function LongTermRequest({record, contractors,services, section, search}) {
  const measurements=record.measurements ?? {};
  const yard=(key)=>measurements[key] ? ['Included',measurements[key+'Size']].filter(Boolean).join(' · ') : 'Not included';
  const facts=[['Service date',record.scheduledDate?.slice(0,10)],['Price',record.pricingMode==='customer_budget'?`Customer budget: CAD ${(record.estimatedBudgetCents/100).toFixed(2)}`:record.total==null?'Not provided':`CAD ${Number(record.total).toFixed(2)}`],
    ['Driveway',measurements.driveway],['Walkway',measurements.walkway],['Front yard',yard('frontYard')],['Backyard',yard('backyard')]];
  return <article className="long-term-request" id={'request-'+record.id}>
    <header className="request-heading"><div><span className="request-eyebrow">Awaiting assignment</span><h3>{record.title}</h3><p>{record.detail}</p></div><span className="request-number">#{record.id}</span></header>
    <div className="request-content"><section aria-label="Job information"><h4>Job information</h4><p className="request-address">{record.address}</p>
      <ProjectAnswers data={record}/>
      <BookingEditor key={`${record.id}-${record.version}`} record={{id:record.id,version:record.version,status:record.status,request:record}} services={services}/>
      {record.customerQuotation&&<p role="status">Quotation {record.customerQuotation.status} · Email {record.customerQuotation.emailStatus}</p>}
      <dl className="request-facts">{facts.filter(([,value])=>value!=null&&value!=='').map(([label,value])=><div key={label}><dt>{label}</dt><dd>{String(value)}</dd></div>)}</dl>
      {(record.notes||record.propertyNotes)&&<div className="request-instructions"><h4>Instructions</h4>{record.notes&&<p>{record.notes}</p>}{record.propertyNotes&&<p>{record.propertyNotes}</p>}</div>}
    </section><form action={dispatchJob.bind(null,record.id,section,search)} className="request-assignment"><h4>Assign this request</h4>
      <label htmlFor={'contractor-'+record.id}>Contractor</label><select id={'contractor-'+record.id} name="contractorId" required defaultValue=""><option value="" disabled>Choose a contractor</option>{contractors.filter(c=>c.status==='Active').map(c=><option value={c.id} key={c.id}>{c.title} — {c.detail}</option>)}</select>
      <label htmlFor={'note-'+record.id}>Admin note <span>(optional)</span></label><input id={'note-'+record.id} name="note" maxLength={2000}/>
      <button type="submit" disabled={!!record.customerQuotation&&record.customerQuotation.status!=='approved'}>Assign request</button>
      {record.customerQuotation&&record.customerQuotation.status!=='approved'&&<p role="status">{record.customerQuotation.status==='rejected'?'The customer rejected this quotation. Send a revision and obtain approval before assigning.':'Waiting for customer approval. This request stays here until the quotation is approved and a contractor is assigned.'}</p>}
    </form></div>
  </article>;
}
