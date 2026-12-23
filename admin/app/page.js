import { resolveAdminMapConfig } from './map-config.mjs';
import { adminRequest } from './admin-api';
import { Dashboard } from './dashboard';

export const dynamic = 'force-dynamic';

export default async function Page({ searchParams }) {
  try {
    const { section, search, result, email } = await searchParams;
    const dashboard = await adminRequest('/dashboard');
    const { LargeJobs: _retired, ...catalogDashboard } = dashboard;
    const {OneTimeJobs=[],LongTermJobs=[],...remaining}=catalogDashboard;
    const ServiceRequests=[...OneTimeJobs.map(record=>({...record.request,id:record.id,title:record.title,detail:record.detail,status:record.status,version:record.version,address:record.request?.property?.address,customerQuotation:record.customerQuotation})),...LongTermJobs].sort((a,b)=>Number(b.id)-Number(a.id));
    const data = { Map: [], ...remaining, ServiceRequests, Quotations:[...ServiceRequests,...remaining.Orders.filter(record=>record.customerQuotation).map(record=>({...record.request,id:record.id,title:record.title,detail:record.detail,status:record.status,version:record.version,customerQuotation:record.customerQuotation,assigned:record.assigned}))] };
    data.Messages=[];
    data.Reviews=[];
    const requestedSection=['OneTimeJobs','LongTermJobs'].includes(section)?'ServiceRequests':section;
    let serviceCategories = null;
    let mapData = null;
    let mapError = false;
    if (section === 'Map') {
      try {
        mapData = await adminRequest('/map');
      } catch (error) {
        console.error(error);
        mapError = true;
      }
    }
    const maps = resolveAdminMapConfig(mapData?.browserMapConfig, process.env);
    return <Dashboard data={data} deliveryStatus={['sent','failed','unavailable','superseded'].includes(email)?email:null} serviceCategories={serviceCategories} mapData={mapData} mapError={mapError}
      mapKey={maps.key} mapId={maps.mapId}
      section={typeof requestedSection === 'string' && Object.hasOwn(data, requestedSection) ? requestedSection : 'Customers'}
      result={result}
      search={typeof search === 'string' ? search : ''}
    />;
  } catch (error) {
    console.error(error);
    return <main><h1>Quality Copilot Admin</h1><p>Could not load Quality Copilot. Check the API connection and server configuration.</p></main>;
  }
}
