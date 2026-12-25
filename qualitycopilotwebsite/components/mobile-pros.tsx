'use client';

import Link from 'next/link';
import { QcDirectoryPhotos } from './qc-directory-photos';
import { useEffect, useRef, useState } from 'react';
import type { Professional, Service } from '@/lib/discovery';
import { Icon } from './icons';
import './mobile-pros-v2.css';

type Pro = Professional & { projects: { name: string; image: string; tags: string[] }[] };
type Filters = { service: string; area: string; project: string; rating: string; sort: string };

function matches(query: string, ...fields: string[]) {
  const text = fields.join(' ').toLowerCase();
  return query.trim().toLowerCase().split(/\s+/).every(word => text.includes(word));
}

function Catalogue({ services }: { services: Service[] | null }) {
  const [query, setQuery] = useState('');
  const groups = new Map<string, Service[]>();
  for (const service of services ?? []) {
    if (!matches(query, service.title, service.categoryName ?? '', service.description ?? '')) continue;
    const label = service.categoryName || 'Services';
    const rows = groups.get(label) ?? [];
    rows.push(service);
    groups.set(label, rows);
  }
  return <>
    <section className="mobile-pro-intro">
      <div className="mobile-pro-heading">
        <h1>Find Quality Pros</h1>
        <Link href="/pros?view=results">All pros <span aria-hidden="true">›</span></Link>
      </div>
      <div className="mobile-pro-search-field">
        <Icon name="search" />
        <input type="search" aria-label="Search services" placeholder="What service do you need?" value={query} onChange={event => setQuery(event.target.value)} />
      </div>
    </section>
    {!groups.size && <p className="discovery-empty">{services ? 'No matching services found.' : 'Services could not load. Please try again shortly.'}</p>}
    {[...groups].map(([name, rows]) => <section key={name} className="mobile-pro-category">
      <h2>{name}</h2>
      <div className="mobile-pro-services">
        {rows.map(item => <Link key={item.id} href={`/pros?service=${encodeURIComponent(item.id)}`}>
          <div>{item.imageUrl ? <img src={item.imageUrl} alt="" loading="lazy" /> : <Icon name="tools" />}</div>
          <strong>{item.title}</strong>
        </Link>)}
      </div>
    </section>)}
  </>;
}

function Results({ services, professionals, initialService, initialArea }: { services: Service[]; professionals: Pro[] | null; initialService: string; initialArea: string }) {
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<Filters>({ service: initialService, area: initialArea, project: '', rating: '', sort: 'name' });
  const [draft, setDraft] = useState(filters);
  const [panel, setPanel] = useState('all');
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const locationRequest = useRef(0);
  const titles = new Map(services.map(service => [service.id, service.title]));
  const availableAreas = [...new Set((professionals ?? []).flatMap(pro => pro.areas))].sort();
  const projectTypes = [...new Set((professionals ?? []).flatMap(pro => pro.projects.flatMap(project => project.tags)))].sort();
  const found = professionals?.filter(pro =>
    (!filters.service || pro.serviceIds.includes(filters.service)) &&
    (!filters.area || pro.areas.some(area => matches(filters.area, area))) &&
    (!filters.project || pro.projects.some(project => project.tags.includes(filters.project))) &&
    (pro.rating ?? 0) >= Number(filters.rating) &&
    matches(query, pro.name, pro.category, ...pro.areas, ...pro.serviceIds.map(id => titles.get(id) ?? ''), ...pro.projects.flatMap(project => [project.name, ...project.tags]))
  ).sort((a, b) => {
    const score = filters.sort === 'rating' ? (b.rating ?? 0) - (a.rating ?? 0)
      : filters.sort === 'projects' ? b.projects.length - a.projects.length : 0;
    return score || a.name.localeCompare(b.name);
  });

  useEffect(() => {
    const currentDialog = dialog.current;
    try {
      if (initialArea || !initialService || !currentDialog || sessionStorage.getItem('qc-pros-location-prompt')) return;
      sessionStorage.setItem('qc-pros-location-prompt', 'shown');
      setPanel('area');
      currentDialog.showModal();
    } catch { /* Location remains accessible through the filter button. */ }
    return () => { locationRequest.current++; };
  }, [initialService, initialArea]);

  function open(next: string) {
    setDraft(filters);
    setPanel(next);
    setLocationError('');
    dialog.current?.showModal();
  }

  function useLocation() {
    if (!navigator.geolocation) {
      setLocationError('Enter your city to find local pros.');
      return;
    }
    const requestId = ++locationRequest.current;
    setLocating(true);
    setLocationError('');
    function failed() {
      if (requestId !== locationRequest.current) return;
      setLocationError('Location is unavailable. You can enter your city instead.');
      setLocating(false);
    }
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      if (requestId !== locationRequest.current) return;
      try {
        const response = await fetch('/pros/location', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lat: Number(coords.latitude.toFixed(2)), lng: Number(coords.longitude.toFixed(2)) }),
        });
        const place = await response.json();
        if (!response.ok || !place.city) return failed();
        if (requestId === locationRequest.current) {
          setDraft(current => ({ ...current, area: place.city }));
          setLocating(false);
        }
      } catch { failed(); }
    }, failed, { timeout: 12000 });
  }

  return <>
    <div className="mobile-pro-heading">
      <h1>{filters.service ? titles.get(filters.service) ?? "Quality Pros" : "Quality Pros"}</h1>
      <Link href="/pros">‹ Services</Link>
    </div>
    <div className="mobile-pro-search-field">
      <Icon name="search" />
      <input type="search" aria-label="Search professionals" placeholder="Search professionals" value={query} onChange={event => setQuery(event.target.value)} />
    </div>
    <div className="mobile-pro-filters mobile-pro-filter-options" aria-label="Professional filters">
      <button onClick={() => open('all')}><Icon name="sliders" />All filters</button>
      <button onClick={() => open('area')}><Icon name="search" />{filters.area || "Location"} <span aria-hidden="true">⌄</span></button>
      <button onClick={() => open('service')}>Pro category <span aria-hidden="true">⌄</span></button>
      <button onClick={() => open('project')}>Project type <span aria-hidden="true">⌄</span></button>
    </div>
    <div className="mobile-pro-filters">
      {(['service', 'area', 'project', 'rating'] as const).map(key => filters[key] &&
        <button key={key} className="mobile-pro-active" onClick={() => setFilters(current => ({ ...current, [key]: '' }))} aria-label={`Clear ${key} filter`}>
          {key === 'service' ? titles.get(filters.service) ?? filters.service : key === 'rating' ? `${filters.rating}+ stars` : filters[key]} ×
        </button>)}
    </div>
    {found && <p className="mobile-pro-count" role="status">{found.length} {found.length === 1 ? 'professional' : 'professionals'}</p>}
    {!found?.length && <p className="discovery-empty">{found ? 'No professionals match your filters.' : 'Professionals could not load. Please try again shortly.'}</p>}
    <div className="mobile-pro-results">
      {found?.map(pro => {
        const profile = `/${encodeURIComponent(pro.slug)}`;
        const images = [...new Set([pro.cover, ...pro.projects.map(project => project.image)])].filter((image): image is string => Boolean(image)).slice(0, 6);
        return <article key={pro.slug} className="mobile-pro-card">
          <QcDirectoryPhotos images={images} profile={profile} name={pro.name} hasLogo={pro.hasLogo}/>
          <div className="mobile-pro-card-body">
            <div className="discovery-pro-name">

              <div><h2><Link href={profile}>{pro.name}</Link></h2>{pro.category && <p>{pro.category}</p>}</div>
            </div>
            {typeof pro.rating === 'number' && <p className="qc-pro-rating">
    <span aria-hidden="true">★</span> {pro.rating.toFixed(1)}
    {typeof pro.reviewCount === 'number' && <span className="qc-pro-review-count"> ({pro.reviewCount} {pro.reviewCount === 1 ? 'review' : 'reviews'})</span>}
  </p>}
            {pro.description && <p className="qc-directory-detail">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
     <rect x="3" y="7" width="18" height="14" rx="2"/>
     <path d="M8 7V4h8v3M3 13h18"/>
    </svg>
    <span>{pro.description}</span>
   </p>}
   {!!pro.areas.length && <p className="qc-directory-detail">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
     <path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/>
     <circle cx="12" cy="10" r="2.5"/>
    </svg>
    <span>{pro.areas.join(', ')}</span>
   </p>}
            <div className="qc-pro-card-actions">
   <Link className="btn dark" href={`${profile}?contact=1`}>
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
     <rect x="3" y="5" width="18" height="14" rx="2"/>
     <path d="m3 6 9 7 9-7"/>
    </svg>
    Send Message
   </Link>
  </div>
          </div>
        </article>;
      })}
    </div>
    <dialog className="mobile-pro-dialog" ref={dialog} onClose={() => { locationRequest.current++; setLocating(false); }} aria-labelledby="pros-filter-title">
      <form onSubmit={event => { event.preventDefault(); setFilters({ ...draft, area: draft.area.trim() }); dialog.current?.close(); }}>
        <h2 id="pros-filter-title">{panel === 'area' ? 'See local pros' : 'Filter professionals'}</h2>
        {(panel === 'all' || panel === 'area') && <>
          <label>City or service area<input list="qc-pro-areas" placeholder="Enter your city" value={draft.area} maxLength={100} onChange={event => setDraft({ ...draft, area: event.target.value })} /></label>
          <datalist id="qc-pro-areas">{availableAreas.map(area => <option key={area} value={area}/>)}</datalist>
          <button className="btn outline" type="button" disabled={locating} onClick={useLocation}>{locating ? 'Finding your city…' : 'Use my location'}</button>
          {locationError && <p role="status">{locationError}</p>}
        </>}
        {(panel === 'all' || panel === 'service') && <label>Pro category<select value={draft.service} onChange={event => setDraft({ ...draft, service: event.target.value })}>
          <option value="">All services</option>{services.map(service => <option value={service.id} key={service.id}>{service.title}</option>)}
        </select></label>}
        {(panel === 'all' || panel === 'project') && <label>Project type<select value={draft.project} onChange={event => setDraft({ ...draft, project: event.target.value })}>
          <option value="">All project types</option>{projectTypes.map(project => <option key={project}>{project}</option>)}
        </select></label>}
        {panel === 'all' && <>
          <label>Minimum rating<select value={draft.rating} onChange={event => setDraft({ ...draft, rating: event.target.value })}>
            <option value="">Any rating</option><option value="4">4 stars and up</option><option value="4.5">4.5 stars and up</option><option value="5">5 stars</option>
          </select></label>
          <label>Sort by<select value={draft.sort} onChange={event => setDraft({ ...draft, sort: event.target.value })}>
            <option value="name">Name</option><option value="rating">Highest rated</option><option value="projects">Most pictured projects</option>
          </select></label>
        </>}
        <div className="mobile-pro-filters">
          <button type="button" onClick={() => dialog.current?.close()}>{panel === 'area' ? 'Not now' : 'Cancel'}</button>
          <button type="submit" className="btn dark" disabled={locating}>Apply filters</button>
        </div>
      </form>
    </dialog>
  </>;
}

export function MobilePros({ services, professionals, results, initialService, initialArea = "" }: { services: Service[] | null; professionals: Pro[] | null; results: boolean; initialService: string; initialArea?: string }) {
  return <div className="mobile-pros">
    {results ? <Results services={services ?? []} professionals={professionals} initialService={initialService} initialArea={initialArea} /> : <Catalogue services={services} />}
  </div>;
}
