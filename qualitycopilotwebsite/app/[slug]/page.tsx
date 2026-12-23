import type { Metadata } from 'next';
import '@/components/profile-refinement.css';
import { MainProfileVideo } from '@/components/contractor-collections';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getContractor, mediaUrl, redirectContractorSlug, type ContractorQuery } from '@/lib/contractor-source';
import { getServices, serviceUrl } from '@/lib/discovery';
import { Cards, CoverCarousel, Ideabooks, ProjectsAndVideos, ReadMore, ShareButton } from '@/components/contractor-profile';
import { ContractorListPreviews, ContractorMobileContact, contractorIdeabookCards, contractorProjectCards, contractorVideoCards } from '@/components/contractor-collections';
import { MaterialBrowser } from '@/components/material-browser';
import { ProfileEngagement } from '@/components/profile-engagement';
import { getMaterials } from '@/lib/materials';

type Props = { params: Promise<{ slug: string }>; searchParams: ContractorQuery };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const contractor = await getContractor(slug);
  if (!contractor) return { title: 'Profile not found' };
  return {
    title: contractor.businessName,
    description: contractor.about.slice(0, 160) || `${contractor.businessName} on Quality Copilot.`,
  };
}

function SocialIcon({ label }: { label: string }) {
  const name = label.toLowerCase();
  if (name === 'facebook') return <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M13.5 21v-7.5H16l.4-3h-2.9V8.6c0-.9.3-1.5 1.5-1.5h1.5V4.4a20 20 0 0 0-2.2-.1c-2.2 0-3.8 1.4-3.8 3.9v2.3H8v3h2.5V21z" /></svg>;
  if (name === 'instagram') return <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" /></svg>;
  if (name === 'x') return <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M17.8 3h3.1l-6.8 7.8L22 21h-6.2l-4.9-6.4L5.3 21H2.2l7.3-8.3L2 3h6.4l4.4 5.8zm-1.1 16.2h1.7L7.4 4.7H5.6z" /></svg>;
  return <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></svg>;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export default async function ContractorProfilePage({ params, searchParams }: Props) {
  const { slug } = await params;
  const c = await getContractor(slug);
  if (!c) notFound();
  await redirectContractorSlug(slug, c.slug, '', searchParams);
  const [catalogue, supplierMaterials] = await Promise.all([c.serviceIds.length ? getServices() : null, getMaterials(slug)]);
  const services = catalogue?.filter(service => c.serviceIds.includes(service.id)) ?? [];
  const materials = supplierMaterials ?? [];

  const url = (id: string) => mediaUrl(slug, id);
  const projects = contractorProjectCards(c);
  const videos = contractorVideoCards(c);
  const ideabooks = contractorIdeabookCards(c);
  const ratings = c.reviews.flatMap(review => review.rating === null ? [] : [review.rating]);
  const averageRating = ratings.length ? (ratings.reduce((total, rating) => total + rating, 0) / ratings.length).toFixed(1) : null;

  const sections = [
    ['about', 'About Us', Boolean(c.about)],
    ['projects', 'Projects', projects.length > 0 || videos.length > 0],
    ['materials', 'Materials', materials.length > 0],
    ['business', 'Business', true],
    ['services', 'Services', c.services.length > 0 || services.length > 0],
    ['areas', 'Areas', c.areas.length > 0],
    ['credentials', 'Credentials', c.credentials.length > 0],
    ['reviews', 'Reviews', true],
    ['ideabooks', 'Ideabooks', c.ideabooks.length > 0],
  ].filter(([, , show]) => show) as [string, string, boolean][];

  return <div className="cp cp-mobile-page cp-profile">
    <div className="cp-main">
      <div className="cp-mobile-only cp-profile-back"><Link href="/professionals">← Professionals</Link></div>
      <CoverCarousel images={c.coverImages.map(url)} name={c.businessName} />

      <div className="cp-identity">
        {c.hasLogo
          ? <img className="cp-logo" src={`/${slug}/logo`} alt={`${c.businessName} logo`} />
          : <div className="cp-logo cp-logo-empty" aria-hidden="true">{c.businessName.slice(0, 1).toUpperCase()}</div>}
        <div>
          <h1>{c.businessName}</h1>
          {true && <a className="cp-meta" href="#reviews">
            <span className="cp-review-stars">{'★'.repeat(Math.round(Number(averageRating??0)))}{'☆'.repeat(5-Math.round(Number(averageRating??0)))}</span> {averageRating??'No ratings yet'} · {plural(c.reviews.length,'Review')}
          </a>}
          <p className="cp-meta">{[
            projects.length ? plural(projects.length, 'Project') : '',
            materials.length ? plural(materials.length, 'Material') : '',
            plural(c.stats.totalFollowers, 'Follower'),
          ].filter(Boolean).join(' · ')}</p>
          {c.mainServices.length > 0 && <p className="cp-services-line">{c.mainServices.join(' · ')}</p>}
        </div>
      </div>

      <div className="cp-actions">
        <ProfileEngagement slug={c.slug} businessName={c.businessName} kind="messages"/>
        <ShareButton name={c.businessName} />
        {c.website && <a className="cp-action" href={c.website} target="_blank" rel="noopener noreferrer">Website ↗</a>}
        {c.phone && <a className="cp-action" href={`tel:${c.phone}`}>Call</a>}
      </div>

      <nav className="cp-tabs cp-responsive-tabs" aria-label="Profile sections">
        {sections.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}
      </nav>

      {c.about && <section id="about" className="cp-section"><h2 className="cp-mobile-only">About us</h2><ReadMore text={c.about} /></section>}

      <MainProfileVideo contractor={c}/>
      {(projects.length > 0 || videos.length > 0) && <section id="projects" className="cp-section">
        <div className="cp-desktop-only">
          {!!projects.length && <div className="cp-section-heading"><h2>Portfolio</h2><Link href={`/${slug}/projects`}>View all projects ↗</Link></div>}
          <ProjectsAndVideos projects={projects} videos={videos} />
        </div>
        <div className="cp-mobile-only">
          {!!projects.length && <>
            <div className="cp-section-heading"><h2>{plural(projects.length, 'Project')}</h2><Link href={`/${slug}/projects`}>View all ›</Link></div>
            <Cards cards={projects} columns={2} pageSize={6} emptyLabel="No projects yet." noun="Projects" rail />
          </>}
          {!!videos.length && <>
            <div className="cp-section-heading"><h2>{plural(videos.length, 'Video')}</h2></div>
            <Cards cards={videos} columns={2} pageSize={6} emptyLabel="No videos yet." noun="Videos" rail />
          </>}
        </div>
      </section>}

      <ContractorListPreviews contractor={c}/>

      {!!materials.length && <section id="materials" className="cp-section">
        <div className="cp-section-heading"><h2>Materials</h2><Link href={`/shop?supplier=${encodeURIComponent(slug)}`}>Shop all ›</Link></div>
        <MaterialBrowser materials={materials} supplier={slug}/>
      </section>}

      <section id="business" className="cp-section">
        <h2>Business Details</h2>
        <dl className="cp-details">
          <div><dt>Business Name</dt><dd>{c.businessName}</dd></div>
          <div><dt>Followers</dt><dd>{plural(c.stats.totalFollowers, 'Follower')}</dd></div>
          {c.phone && <div><dt>Phone Number</dt><dd><a href={`tel:${c.phone}`}>{c.phone}</a></dd></div>}
          {c.socialLinks.length > 0 && <div><dt>Socials</dt><dd className="cp-socials">{c.socialLinks.map(link => (
            <a key={link.label + link.url} href={link.url} target="_blank" rel="noopener noreferrer" aria-label={link.label} title={link.label}><SocialIcon label={link.label} /></a>
          ))}</dd></div>}
          {c.website && <div><dt>Website</dt><dd><a href={c.website} target="_blank" rel="noopener noreferrer">{c.website.replace(/^https?:\/\//, '').replace(/\/$/, '')} ↗</a></dd></div>}
          {c.address && <div><dt>Address</dt><dd>{c.address}</dd></div>}
        </dl>
      </section>

      {(c.services.length > 0 || services.length > 0) && <section id="services" className="cp-section">
        <h2>Services Provided</h2>
        <ul className="cp-list">
          {services.map(service => <li key={service.id}><Link className="discovery-back" href={serviceUrl(service.id)}>{service.title} ↗</Link></li>)}
          {c.services.filter(name => !services.some(service => service.title.toLowerCase() === name.toLowerCase())).map(name => <li key={name}>{name}</li>)}
        </ul>
      </section>}

      {c.areas.length > 0 && <section id="areas" className="cp-section">
        <h2>Areas Served</h2>
        <ul className="cp-list">{c.areas.map(a => <li key={a}>{a}</li>)}</ul>
      </section>}

      {c.credentials.length > 0 && <section id="credentials" className="cp-section">
        <h2>Credentials</h2>
        <p className="cp-muted">{plural(c.credentials.length, 'Credential')}</p>
        <ul className="cp-badges">{c.credentials.map((item, i) => <li key={item.name + i}>
          {item.badge ? <img src={url(item.badge)} alt="" loading="lazy" /> : <span className="cp-badge-empty" aria-hidden="true">✓</span>}
          <span>{item.name}</span>
        </li>)}</ul>
      </section>}

      {true && <section id="reviews" className="cp-section" aria-labelledby="profile-reviews-heading">
        <div className="cp-section-heading">
          <h2 id="profile-reviews-heading">{plural(c.reviews.length, 'Review')}</h2>
          <ProfileEngagement slug={c.slug} businessName={c.businessName} kind="reviews"/>
        </div>
        {!c.reviews.length&&<p className="cp-muted">Be the first to review this business.</p>}
        {c.reviews.map(review => <article className="cp-review" key={review.id}>
          <header>
            <h3>{review.reviewerName}</h3>
            {review.rating !== null && <span className="cp-review-stars" role="img" aria-label={`${review.rating} out of 5 stars`}>
              {'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}
            </span>}
          </header>
          <ReadMore text={review.message}/>
          <small className="cp-meta">Shared by Quality Copilot</small>
          {review.businessReply && <div className="cp-review-reply">
            <strong>Response from {c.businessName}</strong>
            <ReadMore text={review.businessReply}/>
          </div>}
        </article>)}
      </section>}
      {ideabooks.length > 0 && <section id="ideabooks" className="cp-section">
        <div className="cp-desktop-only">
          <div className="cp-section-heading"><h2>{plural(ideabooks.length, 'Ideabook')}</h2><Link href={`/${slug}/ideabooks`}>View all ideabooks ↗</Link></div>
          <Ideabooks ideabooks={ideabooks} />
        </div>
        <Link className="cp-mobile-only cp-ideabooks-link" href={`/${slug}/ideabooks`}>
          <strong>Ideabooks</strong><span>{ideabooks.length} ›</span>
        </Link>
      </section>}
    </div>

    <aside className="cp-aside cp-desktop-only">
      <div className="cp-contact">
        <h2>Contact {c.businessName}</h2>
        <ProfileEngagement slug={c.slug} businessName={c.businessName} kind="messages"/>
        {c.phone && <a className="btn dark" href={`tel:${c.phone}`}>Call {c.phone}</a>}
        {c.website && <a className="btn outline" href={c.website} target="_blank" rel="noopener noreferrer">Visit website ↗</a>}
        {c.address && <p>{c.address}</p>}

      </div>
    </aside>
    <ContractorMobileContact contractor={c}/>
  </div>;
}
