import { data } from '@/lib/data';
import { Hero } from '@/components/hero';
import { TransformationSlider, ProjectListing, ProjectSlider } from '@/components/projects';
import { getProjects } from '@/lib/project-source';
import { CategoryCards, FranchisePanel, SectionHead, Steps, TrainingPanel } from '@/components/shared';
import { Icon } from '@/components/icons';

export default async function Home() {
  const projects = await getProjects();
  return <>
    <Hero />
    <div className="intro-strip"><h2>Beautiful spaces.<br />Thoughtfully designed.</h2><p>Discover design inspiration, real project portfolios and opportunities to learn the skills behind great spaces.</p><img src="/images/garden.webp" alt="Landscaped outdoor seating" loading="lazy" /></div>
    <section className="section" id="featured"><SectionHead title="Explore Real Projects" description="Discover ideas for every space." href="/projects" label="View All Projects →" /><ProjectListing projects={projects} featured /><ProjectSlider projects={projects} /></section>
    <section className="section"><SectionHead title="Browse by Category" description="Find inspiration for the space you want to transform." href="/categories" label="All Categories →" /><CategoryCards /></section>
    <section className="section"><SectionHead title="Before & After" description="See how design ideas can transform a space." href="/before-after" label="Explore Transformations →" /><TransformationSlider projects={projects} /><p className="notice">Illustrative renovation concepts for this website preview.</p></section>
    <section className="section"><TrainingPanel /><div style={{ marginTop: 32 }}><h3>Your Journey from Learning to Business</h3><Steps /></div></section>
    <section className="section"><FranchisePanel /></section>
    <section className="section"><SectionHead title="Our Services" description="Discover the services available through our platform." /><div className="service-grid">{data.services.map(service => <article key={service.title}><Icon name={service.icon} /><h3>{service.title}</h3><p>{service.description}</p></article>)}</div></section>
  </>;
}
