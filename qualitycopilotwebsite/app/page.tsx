import Link from 'next/link';
import {SiteFlyers} from '@/components/site-flyers';
import { TransformationSlider } from '@/components/projects';
import { getProjects } from '@/lib/project-source';
import { CategoryCards, FranchisePanel, SectionHead, Steps, TrainingPanel } from '@/components/shared';
import { DiscoverySection, ProfessionalCards, SearchBox, ServiceCards } from '@/components/discovery';
import { IdeaGrid } from '@/components/idea-grid';
import { getDirectory, getIdeas, getServices, servicePreviewImage } from '@/lib/discovery';
import { Icon } from '@/components/icons';
import { MarketHome } from '@/components/market-home';

export default async function Home() {
  const [projects, services, directory, ideas] = await Promise.all([getProjects(), getServices(), getDirectory(), getIdeas()]);
  const heroIdea = ideas[0];
  const mobileServices = [...(services ?? [])]
    .sort((a, b) => Number(Boolean(servicePreviewImage(b))) - Number(Boolean(servicePreviewImage(a))))
    .slice(0, 8);
  return <>
    <MarketHome services={services??[]} ideas={ideas} professionals={directory?.professionals??[]}/>
    <div className="legacy-home">
    <div className="discovery home-discovery">
      <div className="mobile-home-discovery">
        <form className="mobile-home-search" action="/search" role="search">
          <button type="submit" aria-label="Search"><Icon name="search" /></button>
          <input type="search" name="q" aria-label="Search Quality Materials" placeholder="Search Quality Materials" maxLength={150} />
        </form>
        <nav aria-label="Explore Quality Materials">
          <Link href="/ideas"><Icon name="photo" />Ideas</Link>
          <Link href="/pros"><Icon name="brief" />Pros</Link>
          <Link href="/shop"><Icon name="shop" />Shop</Link>
          <Link href="/training"><Icon name="learn" />Training</Link>
        </nav>
        <Link href="/join" className="mobile-home-promotion">
          <img src="/images/contractor-promotion.svg" alt="Contractor business tools" />
          <p>Manage your projects, client communications and grow your business with Quality Materials.</p>
        </Link>
        <section className="mobile-home-services">
          <div className="discovery-heading"><h1>Find Professionals</h1><Link href="/pros">See All <span aria-hidden="true">›</span></Link></div>
          {mobileServices.length ? <ServiceCards services={mobileServices} compact preview /> : <p className="discovery-empty">{services ? 'No services are available yet.' : 'Services could not load. Please try again shortly.'}</p>}
        </section>
      </div>
      <section className="discovery-hero">
        <div className="discovery-hero-copy">
          <h1>Ideas for your home.<br /><em>Pros for your project.</em></h1>
          <p>Explore real projects, find a service, and meet the people who can bring your plans to life.</p>
          <SearchBox />
          <div className="discovery-hero-links"><Link href="/services">Browse services</Link><Link href="/professionals">Find a pro</Link></div>
        </div>
        <div className="discovery-hero-media">
          <img src={heroIdea?.image || '/images/modern-home.webp'} alt={heroIdea?.title || 'Modern landscaped home'} fetchPriority="high" />
          {heroIdea && <Link href={heroIdea.href}>{heroIdea.title} <span aria-hidden="true">↗</span></Link>}
        </div>
      </section>
      <div className="home-desktop-services">
        <DiscoverySection title="Browse services" href="/services" linkText="View all services">
          {services?.length ? <ServiceCards services={services.slice(0, 8)} compact /> : <p className="discovery-empty">{services ? 'No services are available yet.' : 'Services could not load. Please try again shortly.'}</p>}
        </DiscoverySection>
      </div>
      <div id="featured"><DiscoverySection title="Explore ideas" href="/ideas" linkText="View all ideas"><IdeaGrid ideas={ideas.slice(0, 12)} /></DiscoverySection></div>
      <DiscoverySection title="Find a professional" href="/professionals" linkText="View all professionals">
        {directory?.professionals.length ? <ProfessionalCards professionals={directory.professionals.slice(0, 4)} ideas={ideas} services={services ?? []} /> : <p className="discovery-empty">{directory ? 'No professional profiles are published yet.' : 'Professionals could not load. Please try again shortly.'}</p>}
      </DiscoverySection>
    </div>
    <section className="section"><SectionHead title="Browse by Category" description="Find inspiration for the space you want to transform." href="/categories" label="All Categories →" /><CategoryCards /></section>
    <section className="section"><SectionHead title="Before & After" description="See how design ideas can transform a space." href="/before-after" label="Explore Transformations →" /><TransformationSlider projects={projects} /><p className="notice">Illustrative renovation concepts for this website preview.</p></section>
    <section className="section"><TrainingPanel /><div style={{ marginTop: 32 }}><h3>Your Journey from Learning to Business</h3><Steps /></div></section>
    <section className="section"><FranchisePanel /></section>
    </div>
    <SiteFlyers/>
  </>;
}
