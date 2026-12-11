'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import type { Project } from '@/lib/project-types';

export function ProjectsMenu({ projects, active, onNavigate }: { projects: Project[]; active: boolean; onNavigate: () => void }) {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const groups = [...new Set(projects.map(p => p.type))];
  const close = () => { setOpen(false); onNavigate(); };
  return <div className={`projects-nav${open ? ' expanded' : ''}`} onMouseEnter={() => { if (window.matchMedia('(hover: hover) and (min-width: 851px)').matches) setOpen(true); }} onMouseLeave={() => { if (window.matchMedia('(hover: hover) and (min-width: 851px)').matches) setOpen(false); }} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }} onKeyDown={event => { if (event.key === 'Escape') { setOpen(false); toggle.current?.focus(); event.stopPropagation(); } }}>
    <div className="projects-nav-trigger"><Link href="/projects" className={active ? 'active' : undefined} aria-current={active ? 'page' : undefined} onClick={close}>Projects</Link><button ref={toggle} className="projects-menu-toggle" aria-label="Browse projects" aria-expanded={open} aria-controls="projects-dropdown" onClick={() => setOpen(!open)}>⌄</button></div>
    <div className="projects-dropdown" id="projects-dropdown" hidden={!open}>
      <div className="projects-menu-panel"><div className="projects-menu-heading"><div><span className="eyebrow">Ideas for every space</span><h2>Explore our projects</h2></div><Link href="/projects" onClick={close} className="text-link">View all projects →</Link></div>
        {groups.length ? <div className="projects-menu-columns">{groups.map(group => <div key={group}><h3>{group}</h3>{projects.filter(project => project.type === group).map(project => <Link key={project.id} href={`/projects/${encodeURIComponent(project.id)}`} onClick={close}>{project.title}</Link>)}</div>)}</div> : <p>New projects are coming soon.</p>}
        <div className="projects-menu-footer"><Link href="/categories" onClick={close}>Browse by category ↗</Link><Link href="/before-after" onClick={close}>Before &amp; after transformations ↗</Link></div>
      </div>
    </div>
  </div>;
}
