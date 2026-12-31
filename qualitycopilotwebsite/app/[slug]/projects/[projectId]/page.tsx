import type { Metadata } from 'next';
import {absoluteUrl} from '@/lib/service-seo';
import {relevantProjects} from '@/lib/service-seo';
import {getServices} from '@/lib/discovery';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ProjectMediaGrid, ShareButton } from '@/components/contractor-profile';
import { ProjectPhotoGallery } from '@/components/project-photo-gallery';
import { ExpandableProjectTags } from '@/components/expandable-project-tags';
import { ContractorMobileContact, contractorProjectMedia } from '@/components/contractor-collections';
import { contractorProjectUrl, getContractor, mediaIdPattern, mediaUrl, projectPhotoIds, redirectContractorSlug, type ContractorQuery } from '@/lib/contractor-source';

type Props = { params: Promise<{ slug: string; projectId: string }>; searchParams: ContractorQuery };

async function findProject({ slug, projectId }: Awaited<Props['params']>) {
  if (!mediaIdPattern.test(projectId)) return null;
  const contractor = await getContractor(slug);
  const project = contractor?.projects.find(item => item.id === projectId);
  return contractor && project ? { contractor, project } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const result = await findProject(await params);
  return { title: result ? `${result.project.name} · ${result.contractor.businessName}` : 'Project unavailable',...(result?{description:`View ${result.project.name} photos and videos by ${result.contractor.businessName}.`,alternates:{canonical:absoluteUrl(contractorProjectUrl(result.contractor.slug,result.project.id))}}:{}) };
}

export default async function ContractorProjectPage({ params, searchParams }: Props) {
  const result = await findProject(await params);
  if (!result) notFound();
  const { contractor, project } = result;
  const { slug } = contractor;
  await redirectContractorSlug((await params).slug, slug, `/projects/${project.id}`, searchParams);
  const photos = projectPhotoIds(project);
  const items = contractorProjectMedia(slug, project);
  const services=(await getServices()??[]).filter(s=>relevantProjects(contractor,s).some(p=>p.id===project.id));

  return <div className="cp cp-mobile-page cp-project-page">
    <section className="cp-main" aria-labelledby="contractor-project-title">
      <nav aria-label="Breadcrumb" className="cp-project-breadcrumb">
        <Link href={`/${slug}`}>{contractor.businessName}</Link>
        <span aria-hidden="true">/</span>
        <Link href={`/${slug}/projects`}>All projects</Link>
      </nav>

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
      <ExpandableProjectTags tags={project.tags}/>
      {services.length>0&&<nav aria-label="Project services"><h2>Related services</h2><ul>{services.map(s=><li key={s.id}><Link href={'/services/'+encodeURIComponent(s.id)}>{s.title}</Link>{' · '}<Link href={`/${slug}#service-${s.id}`}>View {contractor.businessName} portfolio</Link></li>)}</ul></nav>}
      {photos.length>0&&<ProjectPhotoGallery title={project.name} photos={photos.map(id=>({src:mediaUrl(slug,id)}))}/>}
      {items.some(item=>item.kind!=='image')&&<ProjectMediaGrid title={project.name} items={items.filter(item=>item.kind!=='image')}/>}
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
