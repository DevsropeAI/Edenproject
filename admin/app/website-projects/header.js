import ui from './projects.module.css';

export function Header({current,children}){
  return <>
    <a href="/">← Admin dashboard</a>
    <div className={ui.head}>
      <div><h1>Website projects</h1><p>Projects and categories shown on the public website.</p></div>
      {children}
    </div>
    <nav className={ui.tabs} aria-label="Website projects">
      <a href="/website-projects" aria-current={current==='projects'?'page':undefined}>Projects</a>
      <a href="/website-projects/categories" aria-current={current==='categories'?'page':undefined}>Categories</a>
    </nav>
  </>;
}

export function LoadError({error,retry}){
  return <main><a href="/">← Admin dashboard</a><section className="records">
    <h1>Website projects</h1>
    <p role="alert">Could not load website projects: {error.message||'check the backend connection'}.</p>
    <a href={retry}>Try again</a>
  </section></main>;
}
