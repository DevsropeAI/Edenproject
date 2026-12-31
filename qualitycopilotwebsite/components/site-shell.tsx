'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { Project } from '@/lib/project-types';

export type CategoryOption = { id: string; name: string; parent: string | null };
import { ProjectsMenu } from './projects-menu';
import { Icon } from './icons';

const SiteContext = createContext({ saved: [] as string[], toggleSaved: (_id: string) => {}, notify: (_message: string) => {}, categories: [] as CategoryOption[] });
export const useSite = () => useContext(SiteContext);
const navigation = [['/services', 'Services'], ['/ideas', 'Ideas'], ['/professionals', 'Find a Pro'], ['/shop', 'Shop'], ['/projects', 'Projects'], ['/training', 'Training'], ['/franchise', 'Franchise']];

function Brand({ linked = true,src='/brand/quality-materials-logo.png' }: { linked?: boolean;src?:string }) {
  const logo = <img src={src} alt="Quality Materials" width={680} height={230} style={{objectFit:'contain'}} />;
  return linked
    ? <Link className="brand" href="/" aria-label="Quality Materials home">{logo}</Link>
    : <span className="brand">{logo}</span>;
}

export function SiteShell({ children, projects, categories = [],logoUrl }: { children: React.ReactNode; projects: Project[]; categories?: CategoryOption[];logoUrl?:string }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [saved, setSaved] = useState<string[]>([]);
  const [toast, setToast] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => { setMenuOpen(false); }, [pathname]);
  useEffect(() => {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem('hdh-favorites') || '[]');
      if (Array.isArray(stored)) setSaved(stored.filter((id): id is string => typeof id === 'string'));
    } catch { /* Favorites remain available in memory when storage is unavailable. */ }
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, []);
  const notify = useCallback((message: string) => {
    setToast(message);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(''), 2500);
  }, []);
  function toggleSaved(id: string) {
    const next = saved.includes(id) ? saved.filter(value => value !== id) : [...saved, id];
    setSaved(next);
    try { localStorage.setItem('hdh-favorites', JSON.stringify(next)); } catch { /* Optional browser storage. */ }
    notify(next.includes(id) ? 'Saved to your ideas' : 'Removed from saved ideas');
  }
  return <SiteContext.Provider value={{ saved, toggleSaved, notify, categories }}>
    <div className="shell">
      <header className={`topbar${menuOpen ? ' open' : ''}`}>
        <Brand src={logoUrl}/>
        <button className="mobile-toggle icon-button" aria-label="Toggle menu" aria-expanded={menuOpen} aria-controls="main-navigation" onClick={() => setMenuOpen(!menuOpen)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
        </button>
        <nav id="main-navigation" aria-label="Main navigation">{navigation.map(([href, label]) => {
          const active = pathname === href || pathname.startsWith(href + '/');
          if (href === '/projects') return <ProjectsMenu key={href} projects={projects} active={active} onNavigate={() => setMenuOpen(false)} />;
          return <Link key={href} href={href} className={active ? 'active' : undefined} aria-current={active ? 'page' : undefined} onClick={() => setMenuOpen(false)}>{label}</Link>;
        })}</nav>
        <form className="site-header-search" action="/search" role="search"><Icon name="search"/><input name="q" type="search" placeholder="Search Quality Materials" aria-label="Search Quality Materials" maxLength={150}/></form>
        <div className="nav-actions">
          <Link className="icon-button" href="/search" aria-label="Search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></svg></Link>
          <Link className="btn outline nav-saved" href="/saved">Saved</Link><Link className="btn dark nav-sign-in" href="/signin">Sign in</Link>
          <Link className="site-join-pro" href="/apply/professional"><Icon name="brief"/>Join as a Pro</Link>
        </div>
      </header>
      <main id="app" key={pathname} onClick={() => setMenuOpen(false)}>{children}</main>
      {pathname === '/' && <nav className="qc-mobile-bottom" aria-label="Mobile navigation">
        <Link href="/" aria-current="page"><Icon name="house"/>Home</Link>
        <Link href="/ideas"><Icon name="photo"/>Ideas</Link>
        <Link href="/pros"><Icon name="tools"/>For Pros</Link>
        <Link href="/saved"><Icon name="heart"/>Ideabooks</Link>
        <Link href="/signin"><Icon name="person"/>Profile</Link>
      </nav>}
      <footer>
        <div className="footer-top">
          <div><Brand linked={false} src={logoUrl}/><p>Beautiful spaces. Practical skills. New opportunities.</p></div>
          <div><h4>DISCOVER</h4><Link href="/ideas">Project ideas</Link><Link href="/professionals">Find professionals</Link><Link href="/services">Services</Link><Link href="/shop">Materials & products</Link></div>
          <div><h4>FOR PROFESSIONALS</h4><Link href="/apply/professional">Join as a professional</Link><Link href="/projects">Explore projects</Link><Link href="/training">Training</Link><Link href="/franchise">Franchise opportunities</Link></div>
          <div><h4>YOUR QUALITY MATERIALS</h4><Link href="/signin">Sign in</Link><Link href="/saved">Saved ideas</Link><Link href="/categories">Browse categories</Link><Link href="/pros">Professional directory</Link></div>
          {/* Footer navigation is hidden until the links are ready.
          <div>
            <h4>Discover</h4>
            <Link href="/categories">All categories</Link>
            <Link href="/projects">Projects</Link>
            <Link href="/before-after">Before &amp; after</Link>
          </div>
          <div>
            <h4>Build your future</h4>
            <Link href="/training">Training</Link>
            <Link href="/franchise">Franchise program</Link>
            <Link href="/professionals">Professionals</Link>
          </div>
          */}
        </div>
        <div className="footer-bottom">© {new Date().getFullYear()} Quality Materials <span>Design · Build · Train · Franchise</span></div>
      </footer>
    </div>
    <div id="toast" className={toast ? 'show' : ''} role="status" aria-live="polite">{toast}</div>
  </SiteContext.Provider>;
}
