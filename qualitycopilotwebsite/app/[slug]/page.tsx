import {QcReviewLike} from '@/components/qc-review-like';
import {serviceKey} from '../../../shared/service-taxonomy.mjs';
import {relevantProjects as mappedProjects} from '@/lib/service-seo';
import {SiteFlyers} from '@/components/site-flyers';
import {absoluteUrl,contractorServiceUrl,jsonLd,relevantProjects} from '@/lib/service-seo';
import {QcReplyLogo} from '../../components/qc-reply-logo';
import {QcReviewText} from '../../components/qc-review-text';
import type { Metadata } from 'next';
import '@/components/profile-refinement.css';
import '@/components/profile-header-v2.css';
import '@/components/profile-sections-v3.css';
import '@/components/profile-sections-v4.css';
import '@/components/qc-slider-layout.css';
import {ProfileHeaderActions} from '@/components/profile-header-actions';
import {ProfileSectionTabs} from '@/components/profile-section-tabs';
import { MainProfileVideo } from '@/components/contractor-collections';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getContractor, mediaUrl, redirectContractorSlug, type ContractorQuery } from '@/lib/contractor-source';
import { getServices } from '@/lib/discovery';
import { Cards, CoverCarousel, Ideabooks, ProjectsAndVideos, ReadMore, ShareButton } from '@/components/contractor-profile';
import { ContractorListPreviews, ContractorMobileContact, contractorIdeabookCards, contractorProjectCards, contractorVideoCards } from '@/components/contractor-collections';
import { MaterialBrowser } from '@/components/material-browser';
import { ProfileEngagement } from '@/components/profile-engagement';
import { FindQualityPros } from '@/components/find-quality-pros';
import { getDirectory } from '@/lib/discovery';
import { getMaterials } from '@/lib/materials';

type Props = { params: Promise<{ slug: string }>; searchParams: ContractorQuery };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const contractor = await getContractor(slug);
  if (!contractor) return { title: 'Profile not found' };
  const catalogue=await getServices();
  const offerings=[...new Set([...(catalogue??[]).filter(s=>contractor.serviceIds.includes(s.id)||contractor.mainServices.some(name=>serviceKey(name)===serviceKey(s.title))||mappedProjects(contractor,s).length>0).map(s=>s.title),...contractor.services])];
  const description=`${contractor.businessName}${offerings.length?' — '+offerings.join(', '):''}${contractor.areas.length?'. Serving '+contractor.areas.join(', '):''}. View projects, photos and contact details.`;
  return {
    title: contractor.businessName+(offerings.length?' · '+offerings.slice(0,2).join(' & '):''),
    description: description.slice(0,300),
    alternates: {canonical:absoluteUrl('/'+contractor.slug)},
  };
}

function SocialIcon({ label }: { label: string }) {
  const name = label.toLowerCase();
  if (name === 'facebook') return <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M13.5 21v-7.5H16l.4-3h-2.9V8.6c0-.9.3-1.5 1.5-1.5h1.5V4.4a20 20 0 0 0-2.2-.1c-2.2 0-3.8 1.4-3.8 3.9v2.3H8v3h2.5V21z" /></svg>;
  if (name === 'linkedin') return <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M4 9h4v12H4zM6 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4M11 9h4v2c1-2 6-4 6 3v7h-4v-6c0-4-2-3-2 0v6h-4z"/></svg>;
  if (name === 'youtube') return <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="4"/><path d="m10 8 6 4-6 4z" fill="white"/></svg>;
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
  const [discoveryDirectory, discoveryCatalogue, profileQuery] = await Promise.all([
    getDirectory(),
    getServices(),
    searchParams,
  ]);
  const discoveryAreas = [...c.areas, ...(discoveryDirectory?.professionals ?? []).flatMap(pro => pro.areas)];
  const discoveryServices = (discoveryCatalogue ?? []).filter(service => c.serviceIds.includes(service.id));
  const openContact = profileQuery.contact === '1';

  const [catalogue, supplierMaterials] = await Promise.all([getServices(), getMaterials(slug)]);
  const services = catalogue?.filter(service => c.serviceIds.includes(service.id)||c.mainServices.some(name=>serviceKey(name)===serviceKey(service.title))||mappedProjects(c,service).length>0) ?? [];
  const materials = supplierMaterials ?? [];

  const url = (id: string) => mediaUrl(slug, id);
  const projects = contractorProjectCards(c);
  const videos = contractorVideoCards(c);
  const ideabooks = contractorIdeabookCards(c);
  const ratings = c.reviews.flatMap(review => review.rating === null ? [] : [review.rating]);
  const averageRating = ratings.length ? (ratings.reduce((total, rating) => total + rating, 0) / ratings.length).toFixed(1) : null;

  const sections = [
    ['projects', 'Projects', projects.length > 0 || videos.length > 0],
    ['about', 'About Us', Boolean(c.about)],
    ['business', 'Business', true],
    ['services', 'Services', c.services.length > 0 || services.length > 0],
    ['areas', 'Areas', c.areas.length > 0],
    ['awards', 'Awards', c.awards.length > 0],
    ['credentials', 'Credentials', c.credentials.length > 0],
    ['reviews', 'Reviews', true],
    ['ideabooks', 'Ideabooks', c.ideabooks.length > 0],
    ['materials', 'Materials', materials.length > 0],
  ].filter(([, , show]) => show) as [string, string, boolean][];

  return <div className={`cp cp-mobile-page cp-profile${c.coverMode === "slider" ? " qc-slider-layout" : ""}`}>
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html:jsonLd({'@context':'https://schema.org','@type':'LocalBusiness','@id':absoluteUrl('/'+c.slug)+'#business',name:c.businessName,url:absoluteUrl('/'+c.slug),...(c.about?{description:c.about}:{}),...(c.phone?{telephone:c.phone}:{}),...(c.hasLogo?{logo:absoluteUrl('/'+c.slug+'/logo')}:{}),...(c.areas.length?{areaServed:c.areas}:{}),hasOfferCatalog:{'@type':'OfferCatalog',name:'Services provided',itemListElement:services.map(s=>({'@type':'Offer',itemOffered:{'@type':'Service',name:s.title,url:absoluteUrl(contractorServiceUrl(c.slug,s))}}))}})}}/>
    <div className="cp-main">
      <div className="cp-mobile-only cp-profile-back"><Link href="/professionals">← Professionals</Link></div>
      <div className={c.coverMode === 'slider' ? 'qc-slider-cover' : 'qc-default-cover'} style={c.coverMode === 'photo' ? {display:'contents'} : undefined}>
        <CoverCarousel images={(c.coverMode === 'slider' ? c.coverImages : c.coverImages.slice(0,1)).map(url)} name={c.businessName} />
      </div>

      <div className="cp-identity">
        {c.hasLogo
          ? <img className="cp-logo" src={`/${slug}/logo`} alt={`${c.businessName} logo`} />
          : <div className="cp-logo cp-logo-empty" aria-hidden="true">{c.businessName.slice(0, 1).toUpperCase()}</div>}
        <div>
          <h1>{c.businessName}</h1>
          {true && <a className="cp-meta qc-rating-desktop" href="#reviews">
            <span className="cp-review-stars">{'★'.repeat(Math.round(Number(averageRating??0)))}{'☆'.repeat(5-Math.round(Number(averageRating??0)))}</span> {averageRating??'No ratings yet'} · {plural(c.reviews.length,'Review')}
          </a>}
          <p className="cp-meta qc-header-stats">{[
            projects.length ? plural(projects.length, 'Project') : '',
            materials.length ? plural(materials.length, 'Material') : '',
            plural(c.stats.totalFollowers, 'Follower'),
          ].filter(Boolean).join(' · ')}</p>
          <a className="qc-rating-mobile" href="#reviews">
            {averageRating&&<span className="qc-rating-number">{averageRating}</span>}
            <span className="qc-rating-stars" aria-label={averageRating?averageRating+' out of 5 stars':'Not yet rated'}>
              {Array.from({length:5},(_,i)=><svg key={i} viewBox="0 0 24 24" fill={i<Math.round(Number(averageRating??0))?'currentColor':'#e8e2d3'} aria-hidden="true"><path d="m12 2 3 6.4 7 .9-5.1 5 1.2 7-6.1-3.3-6.1 3.3 1.2-7-5.1-5 7-.9z"/></svg>)}
            </span>
            <span>{plural(c.reviews.length,'Review')}</span>
          </a>
          {c.address&&<p className="qc-profile-location">{c.address}</p>}
          {c.mainServices.length > 0 && <p className="cp-services-line">{c.mainServices.join(' · ')}</p>}
        </div>
      </div>

      <div className="cp-actions">
        <ProfileEngagement slug={c.slug} businessName={c.businessName} kind="messages" autoOpen={openContact}/>
        <ProfileHeaderActions slug={c.slug} name={c.businessName} website={c.website}/>
        <div className="qc-desktop-profile-actions"><ShareButton name={c.businessName} />
        {c.website && <a className="cp-action" href={c.website} target="_blank" rel="noopener noreferrer">Website ↗</a>}
        {c.phone && <a className="cp-action" href={`tel:${c.phone}`}>Call</a>}</div>
      </div>

      <ProfileSectionTabs sections={sections}/>


      <MainProfileVideo contractor={c}/>
      {(projects.length > 0 || videos.length > 0) && <section id="projects" className="cp-section">
        <div className="cp-desktop-only">
          {!!projects.length && <div className="cp-section-heading"><h2>Portfolio</h2><Link href={`/${slug}/projects`}>View all projects ↗</Link></div>}
          <ProjectsAndVideos projects={projects} videos={videos} />
        </div>
        <div className="cp-mobile-only">
          {!!projects.length && <>
            <div className="cp-section-heading"><h2>{plural(projects.length, 'Project')} for {c.businessName}</h2><Link href={`/${slug}/projects`}>View all ›</Link></div>
            <Cards cards={projects} columns={2} pageSize={6} emptyLabel="No projects yet." noun="Projects" rail />
          </>}
          {!!videos.length && <>
            <div className="cp-section-heading"><h2>{plural(videos.length, 'Video')}</h2></div>
            <Cards cards={videos} columns={2} pageSize={6} emptyLabel="No videos yet." noun="Videos" rail />
          </>}
        </div>
      </section>}

      {c.about && <section id="about" className="cp-section"><h2 className="cp-mobile-only">About Us</h2><ReadMore text={c.about} /></section>}

      <ContractorListPreviews contractor={c}/>

      <section id="business" className="cp-section">
        <h2 className="cp-desktop-only">Business Details</h2>
        <dl className="cp-details">
          <div className="cp-desktop-only"><dt>Business Name</dt><dd>{c.businessName}</dd></div>
          {c.businessCategory && <div><dt>Category</dt><dd>{c.businessCategory}</dd></div>}
          <div className="cp-desktop-only"><dt>Followers</dt><dd>{plural(c.stats.totalFollowers, 'Follower')}</dd></div>
          {c.phone && <div><dt>Phone Number</dt><dd><a href={`tel:${c.phone}`}>{c.phone}</a></dd></div>}
          {c.socialLinks.length > 0 && <div className="qc-social-row"><dt className="cp-desktop-only">Socials</dt><dd className="cp-socials">{c.socialLinks.map(link => (
            <a key={link.label + link.url} href={link.url} target="_blank" rel="noopener noreferrer" aria-label={link.label} title={link.label}><SocialIcon label={link.label} /></a>
          ))}</dd></div>}
          {c.website && <div><dt>Website</dt><dd><a href={c.website} target="_blank" rel="noopener noreferrer">{c.website.replace(/^https?:\/\//, '').replace(/\/$/, '')} ↗</a></dd></div>}
          {c.address && <div><dt>Address</dt><dd>{c.address}</dd></div>}
        </dl>
      </section>

      {(c.services.length > 0 || services.length > 0) && <section id="services" className="cp-section qc-compact-details">
        <h2>Services Provided</h2>
        <ul className="cp-list">
          {services.map(service => <li id={'service-'+service.id} key={service.id} style={{scrollMarginTop:110}}><strong>{service.title}</strong>{relevantProjects(c,service).length>0&&<ul aria-label={service.title+' projects'}>{relevantProjects(c,service).map(project=><li key={project.id}><Link href={`/${c.slug}/projects/${project.id}`}>{project.name} — view project →</Link></li>)}</ul>}</li>)}
          {c.services.filter(name => !services.some(service => service.title.toLowerCase() === name.toLowerCase())).map(name => <li key={name}>{name}</li>)}
        </ul>
      </section>}

      <SiteFlyers slug={c.slug}/>

      {c.areas.length > 0 && <section id="areas" className="cp-section qc-compact-details">
        <h2>Areas Served</h2>
        <ul className="cp-list">{c.areas.map(a => <li key={a}>{a}</li>)}</ul>
      </section>}

      {c.awards.length > 0 && <section id="awards" className="cp-section">
        <h2>{plural(c.awards.length, 'Quality Pro Award')}</h2>
        <ul className="qc-award-rail">
          {c.awards.map(item => <li key={item.id}>
            {item.image
              ? <img src={url(item.image)} alt={item.name} title={item.name} loading="lazy"/>
              : <span className="qc-award-placeholder" aria-label={item.name}>★</span>}
            <span>{item.name}</span>
          </li>)}
        </ul>
      </section>}

      {c.credentials.length > 0 && <section id="credentials" className="cp-section">
        <h2>Credentials</h2>
        <p className="cp-muted">{plural(c.credentials.length, 'Credential')}</p>
        <ul className="cp-badges">{c.credentials.map((item, i) => <li key={item.name + i}>
          {item.badge ? <img src={url(item.badge)} alt="" loading="lazy" /> : <span className="cp-badge-empty" aria-hidden="true">✓</span>}
          <span>{item.name}</span>
        </li>)}</ul>
      </section>}

      <FindQualityPros
        areas={discoveryAreas}
        services={discoveryServices}
      />

      {true && <section id="reviews" className="cp-section" aria-labelledby="profile-reviews-heading">
        <div className="cp-section-heading">
          <h2 id="profile-reviews-heading">{plural(c.reviews.length, 'Review')} for {c.businessName}</h2>
          <ProfileEngagement slug={c.slug} businessName={c.businessName} kind="reviews"/>
        </div>
        {!c.reviews.length&&<p className="cp-muted">Be the first to review this business.</p>}
        {c.reviews.map(review => <article className="cp-review" key={review.id}>
          <header>
            <div className="qc-review-author">
              <span className="qc-review-avatar" aria-hidden="true">{review.reviewerName.slice(0,1).toUpperCase()}</span>
              <h3>{review.reviewerName}</h3>
            </div>
            {review.rating !== null && <span className="cp-review-stars" role="img" aria-label={`${review.rating} out of 5 stars`}>
              {Array.from({length:5},(_,index)=><span
                key={index}
                className={index<review.rating!?'qc-star-filled':'qc-star-empty'}
                aria-hidden="true">★</span>)}
            </span>}
          </header>
          {review.createdAt && !Number.isNaN(Date.parse(review.createdAt)) && <div className="qc-review-date" style={{fontSize:12,color:'#777',margin:'8px 0 12px'}}>
            {new Intl.DateTimeFormat('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(review.createdAt))}
          </div>}
          <QcReviewText text={review.message}/>
          <QcReviewLike slug={c.slug} id={review.id} initialCount={review.likeCount}/>

          {review.businessReply && <div className="cp-review-reply qc-business-reply">
            <QcReplyLogo slug={c.slug} name={c.businessName}/>
            <div className="qc-reply-content">
              <strong>Comment from {c.businessName}:</strong>
              <QcReviewText text={review.businessReply}/>
            </div>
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

      {!!materials.length && <section id="materials" className="cp-section">
        <div className="cp-section-heading"><h2>Materials</h2><Link href={`/shop?supplier=${encodeURIComponent(slug)}`}>Shop all ›</Link></div>
        <MaterialBrowser materials={materials} supplier={slug}/>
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
