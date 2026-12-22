import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ProjectMediaGrid, ShareButton, type MediaItem } from '@/components/contractor-profile';
import { ContractorMobileContact, projectLinkedVideoItems } from '@/components/contractor-collections';
import { contractorProjectUrl, getContractor, mediaIdPattern, mediaUrl, projectPhotoIds } from '@/lib/contractor-source';

type Props = { params: Promise<{ slug: string; projectId: string }> };

async function findProject({ slug, projectId }: Awaited<Props['params']>) {
  if (!mediaIdPattern.test(projectId)) return null;
  const contractor = await getContractor(slug);
  const project = contractor?.projects.find(item => item.id === projectId);
  return contractor && project ? { contractor, project } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const result = await findProject(await params);
  return { title: result ? `${result.project.name} · ${result.contractor.businessName}` : 'Project unavailable' };
}

export default async function ContractorProjectPage({ params }: Props) {
  const result = await findProject(await params);
  if (!result) notFound();
  const { contractor, project } = result;
  const { slug } = contractor;
  const photos = projectPhotoIds(project);
  const items: MediaItem[] = [
    ...photos.map(id => ({ src: mediaUrl(slug, id), kind: 'image' as const, title: project.photoTitles[id] })),
    ...project.videos.map(id => ({ src: mediaUrl(slug, id), kind: 'video' as const })),
    ...projectLinkedVideoItems(project, photos[0] ? mediaUrl(slug, photos[0]) : undefined),
  ];

  return <div className="cp cp-mobile-page cp-project-page">
    <section className="cp-main" aria-labelledby="contractor-project-title">
      <nav aria-label="Breadcrumb" className="cp-project-breadcrumb">
        <Link href={`/${slug}`}>{contractor.businessName}</Link>
        <span aria-hidden="true">/</span>
        <Link href={`/${slug}/projects`}>All projects</Link>
      </nav>
      {photos[0] && <img className="cp-mobile-only cp-project-hero" src={mediaUrl(slug, photos[0])} alt="" />}
      <header className="cp-project-heading">
        <div>
          <h1 id="contractor-project-title">{project.name}</h1>
          {photos.length > 0 && <p className="cp-muted">{photos.length} {photos.length === 1 ? 'photo' : 'photos'}</p>}
        </div>
        <ShareButton name={project.name}/>
      </header>
      <Link className="cp-mobile-only cp-collection-owner" href={`/${slug}`}>
        {contractor.hasLogo && <img src={`/${slug}/logo`} alt=""/>}
        <span>{contractor.businessName}</span>
      </Link>
      {project.tags.length > 0 && <ul className="cp-project-tags" aria-label="Project tags">
        {project.tags.map(tag => <li key={tag}>{tag}</li>)}
      </ul>}
      <ProjectMediaGrid title={project.name} items={items}/>
    </section>
    <aside className="cp-aside cp-desktop-only">
      <nav className="cp-contact cp-project-nav" aria-label={`${contractor.businessName} projects`}>
        <h2>Projects by {contractor.businessName}</h2>
        {contractor.projects.map(item => <Link key={item.id} href={contractorProjectUrl(slug, item.id)}
          aria-current={item.id === project.id ? 'page' : undefined}>{item.name}</Link>)}
        <Link href={`/${slug}/projects`}>View all projects</Link>
      </nav>
    </aside>
    <ContractorMobileContact contractor={contractor}/>
  </div>;
}
