import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getCategories, getProjects } from '@/lib/project-source';
import { projectPhotos } from '@/lib/project-types';
import { TransformationSlider, Gallery, ProjectCard } from '@/components/projects';
import { Button, SectionHead } from '@/components/shared';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const project = (await getProjects()).find(p => p.id === slug);
  return { title: project?.title || 'Project not found', description: project?.description };
}

export default async function ProjectPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ photo?: string | string[] }> }) {
  const { slug } = await params;
  const projects = await getProjects();
  const project = projects.find(p => p.id === slug);
  if (!project) notFound();
  const { photo } = await searchParams;
  const selected = typeof photo === 'string' ? Number(photo) : 1;
  const initialPhoto = Number.isSafeInteger(selected) && selected > 0 ? selected - 1 : 0;
  const categoryName = (await getCategories()).find(c => c.id === project.category)?.name ?? project.category.replaceAll('-', ' ');
  return <>
    <div className="page-head project-breadcrumb"><div className="crumb"><Link href="/">Home</Link> / <Link href="/projects">Projects</Link> / {project.title}</div><Link className="text-link" href="/projects">‹ Back to projects</Link></div>
    <div className="project-detail">
      <Gallery key={`${project.id}-${initialPhoto}`} project={project} initialPhoto={initialPhoto} />
      <aside className="project-sidebar"><span className="tag">{project.type}</span><h1>{project.title}</h1><p>{project.description}</p><dl className="project-specs"><div><dt>Space</dt><dd>{categoryName}</dd></div>{project.style && <div><dt>Style</dt><dd>{project.style}</dd></div>}{project.location && <div><dt>Location</dt><dd>{project.location}</dd></div>}{project.designer && <div><dt>Designed by</dt><dd>{project.designer}</dd></div>}<div><dt>Project photos</dt><dd>{projectPhotos(project).length}</dd></div>{project.comparisons.length > 0 && <div><dt>Transformations</dt><dd>{project.comparisons.length}</dd></div>}</dl><div className="project-contact"><h3>Inspired by this project?</h3><p>Find a professional to help bring your ideas to life.</p><Button href="/professionals" kind="dark">Find Professionals →</Button></div></aside>
    </div>
    {project.comparisons.length > 0 && <section className="section"><SectionHead title="Before & After" description="Explore every transformation in this project." /><TransformationSlider projects={[project]} showProjectLink={false} /></section>}
    <section className="section"><SectionHead title="More Projects" href="/projects" /><div className="project-grid">{projects.filter(p => p.id !== slug).slice(0, 3).map(p => <ProjectCard key={p.id} project={p} />)}</div></section>
  </>;
}
