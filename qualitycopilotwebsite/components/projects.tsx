'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent } from 'react';
import { inCategory, projectPhotos, type BeforeAfterPair, type Project } from '@/lib/project-types';
import { useSite } from './site-shell';
import { Empty } from './shared';

function useSwipe(previous: () => void, next: () => void) {
  const start = useRef<{ x: number; y: number } | null>(null);
  return {
    onTouchStart: (event: React.TouchEvent) => { start.current = { x: event.touches[0].clientX, y: event.touches[0].clientY }; },
    onTouchEnd: (event: React.TouchEvent) => {
      if (!start.current) return;
      const dx = event.changedTouches[0].clientX - start.current.x;
      const dy = event.changedTouches[0].clientY - start.current.y;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) { if (dx > 0) previous(); else next(); }
      start.current = null;
    },
  };
}

export function SaveButton({ id, heart = false }: { id: string; heart?: boolean }) {
  const { saved, toggleSaved } = useSite();
  const isSaved = saved.includes(id);
  return <button type="button" className={heart ? `heart${isSaved ? ' saved' : ''}` : 'btn'} aria-pressed={isSaved} aria-label={isSaved ? 'Remove from saved' : 'Save project'} onClick={() => toggleSaved(id)}>{heart ? (isSaved ? '♥' : '♡') : (isSaved ? '♥ Saved' : '♡ Save Idea')}</button>;
}

export function ShareButton({ project }: { project: Project }) {
  const { notify } = useSite();
  async function share() {
    const url = `${window.location.origin}/projects/${encodeURIComponent(project.id)}`;
    try {
      if (navigator.clipboard) { await navigator.clipboard.writeText(url); notify('Project link copied'); }
      else if (navigator.share) await navigator.share({ title: project.title, url });
      else notify('Copy the project link from your address bar to share.');
    } catch (error) { if (!(error instanceof Error && error.name === 'AbortError')) notify('Unable to share this project. Please copy the page address.'); }
  }
  return <button className="btn outline" onClick={share} aria-label="Share project">↗ Share</button>;
}

export function ProjectCard({ project }: { project: Project }) {
  const photos = projectPhotos(project);
  const [index, setIndex] = useState(0);
  const current = index % photos.length;
  const move = (direction: number) => setIndex(value => (value + direction + photos.length) % photos.length);
  const swipe = useSwipe(() => move(-1), () => move(1));
  return <article className="project-card" aria-label={project.title} {...swipe}>
    <Link href={`/projects/${encodeURIComponent(project.id)}?photo=${current + 1}`}><img src={photos[current].src} alt={photos[current].alt} loading="lazy" /><div className="project-label"><strong>{project.title}</strong><small>{project.type}</small></div></Link>
    {photos.length > 1 && <><span className="photo-count" aria-live="polite">{current + 1}/{photos.length}</span><button className="photo-arrow previous" aria-label={`Previous photo of ${project.title}`} onClick={() => move(-1)}>‹</button><button className="photo-arrow next" aria-label={`Next photo of ${project.title}`} onClick={() => move(1)}>›</button><div className="card-dots">{photos.map((photo, i) => <button key={`${photo.id}-${i}`} className={i === current ? 'active' : ''} aria-label={`Show photo ${i + 1} of ${project.title}`} aria-pressed={i === current} onClick={() => setIndex(i)} />)}</div></>}
    <SaveButton id={project.id} heart />
  </article>;
}

export function ProjectListing({ projects: source, category = '', query = '', featured = false }: { projects: Project[]; category?: string; query?: string; featured?: boolean }) {
  const [filter, setFilter] = useState('All');
  const [page, setPage] = useState(0);
  const types = [...new Set(source.map(p => p.type))];
  const filters = ['All', ...types];
  const projects = source.filter(p => (filter === 'All' || p.type === filter) && (!category || inCategory(p, category)) && (!query || [p.title, p.category, p.type, p.description].join(' ').toLowerCase().includes(query.toLowerCase())));
  const pageCount = Math.ceil(projects.length / 5);
  const current = pageCount ? Math.min(page, pageCount - 1) : 0;
  const visible = featured ? projects.slice(current * 5, current * 5 + 5) : projects;
  return <><div className="filters" aria-label="Project filters">{filters.map(value => <button key={value} className={`chip${value === filter ? ' active' : ''}`} aria-pressed={value === filter} onClick={() => { setFilter(value); setPage(0); }}>{value === 'All' ? 'All Projects' : value}</button>)}</div><div className={featured && visible.length >= 5 ? 'bento' : 'project-grid'}>{visible.length ? visible.map(p => <ProjectCard key={p.id} project={p} />) : <Empty title="No matching projects" />}</div>{featured && pageCount > 1 && <div className="collection-controls"><span aria-live="polite">Project collection {current + 1} of {pageCount}</span><button className="icon-button" aria-label="Previous featured projects" disabled={current === 0} onClick={() => setPage(current - 1)}>‹</button><button className="icon-button" aria-label="Next featured projects" disabled={current === pageCount - 1} onClick={() => setPage(current + 1)}>›</button></div>}</>;
}

export function ProjectSlider({ projects }: { projects: Project[] }) {
  const strip = useRef<HTMLDivElement>(null);
  function scroll(direction: number) {
    strip.current?.scrollBy({ left: direction * 320, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }
  if (!projects.length) return null;
  return <div className="project-slider"><div className="section-head" style={{ marginBottom: 12 }}><h3>More inspiration</h3><div className="slider-arrows"><button className="icon-button" onClick={() => scroll(-1)} aria-label="Previous projects">‹</button><button className="icon-button" onClick={() => scroll(1)} aria-label="Next projects">›</button></div></div><div className="slider" ref={strip}>{projects.map(p => <ProjectCard key={p.id} project={p} />)}</div></div>;
}

export function Search({ query = '', category = '', hero = false }: { query?: string; category?: string; hero?: boolean }) {
  const router = useRouter();
  const { categories } = useSite();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const params = new URLSearchParams();
    const q = String(form.get('q') || '').trim();
    const selectedCategory = String(form.get('category') || '');
    if (q) params.set('q', q);
    if (selectedCategory) params.set('category', selectedCategory);
    router.push(`/projects${params.size ? '?' + params : ''}`);
  }
  return <form className={hero ? 'hero-search' : 'search-field'} onSubmit={submit}><span aria-hidden="true">⌕</span><input key={query} name="q" defaultValue={query} placeholder={hero ? 'Search projects, ideas, spaces...' : 'Search project ideas...'} aria-label="Search projects" />{hero ? <select name="category" defaultValue={category} aria-label="Category"><option value="">All categories</option>{categories.filter(c => !c.parent).map(main => <optgroup key={main.id} label={main.name}><option value={main.id}>All {main.name}</option>{categories.filter(c => c.parent === main.id).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>)}</select> : <input type="hidden" name="category" value={category} />}<button className="btn dark">Search</button></form>;
}

export function Compare({ pair }: { pair: BeforeAfterPair }) {
  const [position, setPosition] = useState(50);
  return <div className="compare" style={{ '--position': `${position}%` } as CSSProperties}><img src={pair.before.src} alt={pair.before.alt} loading="lazy" /><img className="after" src={pair.after.src} alt={pair.after.alt} loading="lazy" /><div className="split" /><span className="label">Before</span><span className="label right">After</span><input type="range" min="0" max="100" value={position} onChange={event => setPosition(Number(event.target.value))} aria-label="Before and after comparison" aria-valuetext={`${position}% before, ${100 - position}% after`} /></div>;
}

export function TransformationSlider({ projects, showProjectLink = true }: { projects: Project[]; showProjectLink?: boolean }) {
  const entries = projects.flatMap(project => project.comparisons.map(pair => ({ project, pair })));
  const [index, setIndex] = useState(0);
  if (!entries.length) return <Empty title="No transformations published yet" />;
  const current = index % entries.length;
  const { project, pair } = entries[current];
  const move = (direction: number) => setIndex((current + direction + entries.length) % entries.length);
  return <div className="transformation-slider" role="region" aria-label="Before and after transformations">
    <div className="transformation-heading"><div><span className="eyebrow">{project.title}</span><h3>{pair.title}</h3></div><span className="tag" aria-live="polite">{current + 1} / {entries.length}</span></div>
    <Compare key={`${project.id}-${pair.id}-${current}`} pair={pair} />
    <div className="transformation-footer"><p>Drag the handle to compare before and after.</p>{entries.length > 1 && <div className="slider-arrows"><button className="icon-button" aria-label="Previous transformation" onClick={() => move(-1)}>‹</button><button className="icon-button" aria-label="Next transformation" onClick={() => move(1)}>›</button></div>}</div>
    {entries.length > 1 && <div className="transformation-thumbs">{entries.map(({ pair: item, project: owner }, i) => <button key={`${owner.id}-${item.id}-${i}`} className={i === current ? 'active' : ''} aria-label={`View transformation ${i + 1}: ${item.title}`} aria-pressed={i === current} onClick={() => setIndex(i)}><span><img src={item.before.src} alt="" loading="lazy" /><img src={item.after.src} alt="" loading="lazy" /></span><strong>{item.title}</strong></button>)}</div>}
    {showProjectLink && <div className="actions"><Link className="btn outline" href={`/projects/${encodeURIComponent(project.id)}`}>View Project →</Link></div>}
  </div>;
}

export function Gallery({ project, initialPhoto = 0 }: { project: Project; initialPhoto?: number }) {
  const photos = projectPhotos(project);
  const [index, setIndex] = useState(Math.min(Math.max(0, initialPhoto), photos.length - 1));
  const dialog = useRef<HTMLDialogElement>(null);
  const current = index % photos.length;
  const move = (direction: number) => setIndex(value => (value + direction + photos.length) % photos.length);
  const swipe = useSwipe(() => move(-1), () => move(1));
  function keyboard(event: KeyboardEvent) {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); move(event.key === 'ArrowLeft' ? -1 : 1); }
  }
  function stage(fullscreen = false) {
    return <div className={`gallery-stage${fullscreen ? ' fullscreen-stage' : ''}`} tabIndex={0} role="group" aria-label={`${project.title} photos`} onKeyDown={fullscreen ? undefined : keyboard} {...swipe}>
      <img className={fullscreen ? 'lightbox-image' : 'detail-image'} src={photos[current].src} alt={photos[current].alt} />
      <span className="photo-count" aria-live="polite">{current + 1} / {photos.length}</span>
      {photos.length > 1 && <><button className="photo-arrow previous" aria-label="Previous photo" onClick={() => move(-1)}>‹</button><button className="photo-arrow next" aria-label="Next photo" onClick={() => move(1)}>›</button></>}
      {!fullscreen && <button className="expand-photo" aria-label="View photos fullscreen" onClick={() => dialog.current?.showModal()}>⛶</button>}
    </div>;
  }
  function thumbnail(i: number) {
    return <button key={`${photos[i].id}-${i}`} className={`gallery-thumb${i === current ? ' active' : ''}`} aria-label={`Photo ${i + 1}`} aria-pressed={i === current} onClick={() => setIndex(i)}><img src={photos[i].src} alt={photos[i].alt} loading="lazy" /></button>;
  }
  return <div className="project-gallery">
    {stage()}
    <div className="gallery-caption"><div><p>{photos[current].caption || photos[current].alt}</p>{photos[current].description && <p className="gallery-description">{photos[current].description}</p>}</div><div className="gallery-actions"><ShareButton project={project} /><SaveButton id={project.id} /></div></div>
    <div className="gallery-other"><h3>Other Photos in {project.title}</h3><span>{photos.length} {photos.length === 1 ? 'photo' : 'photos'}</span></div>
    <div className="gallery-thumbs">{photos.slice(0, 4).map((_, i) => thumbnail(i))}{photos.length > 4 && <button className="gallery-see-all" onClick={() => dialog.current?.showModal()} style={{ backgroundImage: `linear-gradient(#14200a88,#14200a88),url("${encodeURI(photos[4].src).replaceAll('"', '%22')}")` }}>See All<br />{photos.length} Photos</button>}</div>
    <dialog ref={dialog} className="gallery-lightbox" aria-label={`${project.title} photo viewer`} onKeyDown={keyboard}>
      <div className="lightbox-header"><button className="text-link" onClick={() => dialog.current?.close()}>‹ Back to project</button><strong>{project.title}</strong><button className="icon-button" aria-label="Close photo viewer" onClick={() => dialog.current?.close()}>×</button></div>
      {stage(true)}<div className="lightbox-caption"><p>{photos[current].caption || photos[current].alt}</p>{photos[current].description && <p className="gallery-description">{photos[current].description}</p>}</div><div className="lightbox-thumbs">{photos.map((_, i) => thumbnail(i))}</div>
    </dialog>
  </div>;
}
