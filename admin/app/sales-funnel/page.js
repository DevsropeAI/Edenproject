import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {sessionCookie,validSession} from '../../admin-auth';
import {adminRequest} from '../admin-api';
import {saveFunnelLead,saveFunnelSettings,switchFunnel} from './actions';

export const metadata={title:'Sales Funnel | Admin'};
const stages=['New','Contacted','Qualified','Site Visit','Quotation Sent','Negotiation','Won','Lost'];
const money=new Intl.NumberFormat('en-CA',{style:'currency',currency:'CAD'});
const stamp=value=>value?String(value).slice(0,10):'';

function funnelOrigin(){
  try{
    const url=new URL(process.env.SALES_FUNNEL_PUBLIC_URL?.trim()||'');
    return ['http:','https:'].includes(url.protocol)&&!url.username&&!url.password ? url.origin : '';
  }catch{return '';}
}

export default async function SalesFunnelPage({searchParams}){
  if(!validSession((await cookies()).get(sessionCookie)?.value))redirect('/login');
  const filters=await searchParams;
  let response;
  try { response=await adminRequest('/sales-funnel'); }
  catch { return <main><a href="/">← Admin</a><h1>Sales Funnel</h1><p role="alert">The sales funnel settings are unavailable. Check the API connection.</p></main>; }
  const {config,leads}=response;
  const today=new Date().toLocaleDateString('en-CA',{timeZone:'America/Toronto'});
  const rows=leads.filter(lead=>[
    ['status',lead.status],['service',lead.details.service],['customer',lead.details.customer],
    ['campaign',lead.details.campaign?.utm_campaign],['source',lead.details.campaign?.utm_source],['salesperson',lead.salesperson],
  ].every(([key,value])=>!filters[key]||String(value??'').toLowerCase().includes(String(filters[key]).toLowerCase()))
    && (!filters.from||stamp(lead.created_at)>=filters.from) && (!filters.to||stamp(lead.created_at)<=filters.to));
  const closed=rows.filter(lead=>lead.status==='Won');
  const followups=rows.filter(lead=>lead.follow_up&&stamp(lead.follow_up)<=today&&!['Won','Lost'].includes(lead.status));
  const stats=[
    ['Leads',rows.length],['New today',rows.filter(lead=>lead.status==='New'&&stamp(lead.created_at)===today).length],
    ['Qualified',rows.filter(lead=>lead.status==='Qualified').length],['Follow-ups due',followups.length],
    ['Quotes sent',rows.filter(lead=>lead.status==='Quotation Sent'||lead.history.some(event=>event.status==='Quotation Sent')).length],
    ['Won',closed.length],['Lost',rows.filter(lead=>lead.status==='Lost').length],
    ['Confirmed sales',money.format(closed.reduce((sum,lead)=>sum+(lead.value_cents||0),0)/100)],
    ['Commission on won leads',money.format(closed.reduce((sum,lead)=>sum+(lead.commission_cents||0),0)/100)],
  ];
  const origin=funnelOrigin();
  const campaignService=String(filters.linkService||'snow-removal');
  const campaignQuery=new URLSearchParams();
  for(const [key,field] of Object.entries({ref:'ref',utm_source:'linkSource',utm_campaign:'linkCampaign',customer:'linkCustomer'})){
    if(typeof filters[field]!=='string')continue;
    const value=filters[field].trim().slice(0,150);
    if(value)campaignQuery.set(key,value);
  }
  const campaignLink=origin&&Object.hasOwn(config.services,campaignService)&&campaignQuery.size
    ? origin+'/sales-funnel/'+campaignService+'?'+campaignQuery.toString() : '';
  return <main>
    <a href="/">← Admin</a><h1>Sales Funnel</h1>
    {filters.result==='saved'&&<p role="status">Saved.</p>}
    {filters.result==='failed'&&<p role="alert">The update failed. Check the values and try again.</p>}
    <section className="records">
      <h2>Funnel website</h2>
      <p>{config.enabled?'Sales funnel is enabled.':'Sales funnel is off.'}</p>
      {!origin&&<p>Set the funnel domain in the Admin server configuration to open the site and create campaign links.</p>}
      <form action={switchFunnel}>
        <button className="button-primary" role="switch" aria-label="Sales funnel homepage" aria-checked={config.enabled} name="enabled" value={String(!config.enabled)}>
          {config.enabled?'Turn sales funnel off':'Turn sales funnel on'}
        </button>
        {config.enabled&&origin&&<p><a href={origin} target="_blank" rel="noreferrer">Open funnel website ↗</a></p>}
      </form>
    </section>
    <section className="records">
      <h2>Campaign link</h2>
      <form className="record-actions" action="/sales-funnel">
        <label>Landing page <select name="linkService" defaultValue={campaignService}>{Object.entries(config.services).map(([id,item])=><option value={id} key={id}>{item.name}</option>)}</select></label>
        <label>Referral code <input name="ref" maxLength={150} defaultValue={filters.ref||''}/></label>
        <label>Source <input name="linkSource" maxLength={150} defaultValue={filters.linkSource||''}/></label>
        <label>Campaign <input name="linkCampaign" maxLength={150} defaultValue={filters.linkCampaign||''}/></label>
        <label>Audience <select name="linkCustomer" defaultValue={filters.linkCustomer||''}><option value="">Any</option><option value="homeowner">Homeowner</option><option value="property-manager">Property manager</option><option value="business">Commercial business</option><option value="general-contractor">General contractor</option><option value="subcontractor">Subcontractor</option></select></label>
        <button type="submit" disabled={!origin}>Generate link</button>
      </form>
      {campaignLink&&<label>Shareable URL <input readOnly value={campaignLink}/></label>}
    </section>
    <section className="records">
      <h2>Season and services</h2>
      <form action={saveFunnelSettings} className="record">
        <label>Active season <select name="season" defaultValue={config.season}>{Object.keys(config.seasons).map(season=><option key={season}>{season}</option>)}</select></label>
        <label>Business phone <input name="phone" type="tel" defaultValue={config.phone}/></label>
        <label>Confirmed service areas <input name="areas" defaultValue={config.areas}/></label>
        <label>Promotion banner <input name="banner" defaultValue={config.banner}/></label>
        <label>Estimate button text <input name="cta" defaultValue={config.cta}/></label>
        <details><summary>Service availability</summary>
          {Object.entries(config.services).map(([id,item])=><label key={id}>{item.name}
            <select name={'availability:'+id} defaultValue={item.availability}>
              <option value="enquiries">Accepting enquiries</option><option value="available">Available</option>
              <option value="limited">Limited availability</option><option value="future">Accepting future bookings</option>
              <option value="unavailable">Unavailable</option>
            </select>
          </label>)}
        </details>
        <details><summary>Seasonal content and service settings</summary>
          <label>Content configuration
            <textarea name="content" rows={18} spellCheck={false} defaultValue={JSON.stringify({seasons:config.seasons,services:config.services},null,2)}/>
          </label>
          <p>Availability values are enquiries, available, limited, future and unavailable. The featured list controls the order. Use one URL per line for portfolio links. Snow service portfolios can also include direct image URLs for the gallery. Write FAQ entries as question | answer.</p>
        </details>
        <button type="submit">Save seasonal settings</button>
      </form>
    </section>
    <section className="records">
      <h2>Lead queue</h2>
      <form className="record-actions" action="/sales-funnel">
        <label>Stage <select name="status" defaultValue={filters.status||''}><option value="">All</option>{stages.map(stage=><option key={stage}>{stage}</option>)}</select></label>
        <label>Service <select name="service" defaultValue={filters.service||''}><option value="">All</option>{Object.entries(config.services).map(([id,item])=><option value={id} key={id}>{item.name}</option>)}</select></label>
        <label>Customer type <input name="customer" defaultValue={filters.customer||''}/></label>
        <label>Salesperson <input name="salesperson" defaultValue={filters.salesperson||''}/></label>
        <label>Source <input name="source" defaultValue={filters.source||''}/></label>
        <label>Campaign <input name="campaign" defaultValue={filters.campaign||''}/></label>
        <label>From <input type="date" name="from" defaultValue={filters.from||''}/></label>
        <label>To <input type="date" name="to" defaultValue={filters.to||''}/></label>
        <button type="submit">Filter leads</button>
      </form>
      <div className="metrics">{stats.map(([label,value])=><article key={label}><span>{label}</span><strong>{value}</strong></article>)}</div>
      {followups.length>0&&<><h3>Follow up today</h3><ul>{followups.map(lead=><li key={lead.id}><a href={'#lead-'+lead.id}>{lead.details.name||lead.details.phone} · {stamp(lead.follow_up)}</a></li>)}</ul></>}
      {rows.length===0&&<p>No leads match these filters.</p>}
      {rows.map(lead=>{const d=lead.details;return <details className="record" id={'lead-'+lead.id} key={lead.id}>
        <summary>{d.name||d.phone} · {config.services[d.service]?.name||d.service} · {lead.status}{d.urgency==='urgent'?' · Urgent':''}</summary>
        <p>{d.company&&d.company+' · '}<a href={'mailto:'+d.email}>{d.email}</a> · <a href={'tel:'+d.phone}>{d.phone}</a></p>
        {[d.location,d.customer,d.property,d.preferredDate].some(Boolean)&&<p>{[d.location,d.customer,d.property,d.preferredDate].filter(Boolean).join(' · ')}</p>}
        {d.requirements&&<p>{d.requirements}</p>}
        <dl>{Object.entries(d.answers||{}).filter(([,value])=>value).map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
        <p>Reference {lead.id} · {stamp(lead.created_at)}</p>
        <p>{Object.entries(d.campaign||{}).filter(([,value])=>value).map(([key,value])=>key+' '+value).join(' · ')}</p>
        {lead.hasPhoto&&<p><a href={'/sales-funnel/photo/'+lead.id} target="_blank" rel="noreferrer">View project photo ↗</a></p>}
        <p>Notification {lead.notification}</p>
        {lead.notification==='failed'&&<form action={saveFunnelLead.bind(null,lead.id)}><button name="action" value="retry">Retry notification</button></form>}
        <form className="record-actions" action={saveFunnelLead.bind(null,lead.id)}>
          <label>Stage <select name="status" defaultValue={lead.status}>{stages.map(stage=><option key={stage}>{stage}</option>)}</select></label>
          <label>Salesperson <input name="salesperson" defaultValue={lead.salesperson||''}/></label>
          <label>Next follow-up <input type="date" name="followUp" defaultValue={stamp(lead.follow_up)}/></label>
          <label>Project value (CAD) <input name="value" type="number" min="0" step=".01" defaultValue={lead.value_cents==null?'':lead.value_cents/100}/></label>
          <label>Commission (CAD) <input name="commission" type="number" min="0" step=".01" defaultValue={lead.commission_cents==null?'':lead.commission_cents/100}/></label>
          <label>Notes <textarea name="notes" defaultValue={lead.notes||''} maxLength={3500}/></label><button type="submit">Save lead</button>
        </form>
        {lead.history.length>0&&<details><summary>Activity history</summary><ul>{lead.history.map((event,index)=><li key={index}>{stamp(event.at)} · {event.status} {event.note}</li>)}</ul></details>}
      </details>;})}
    </section>
  </main>;
}
