import Link from 'next/link';
import {
  contractorIdeabookUrl, contractorProjectUrl, mediaUrl, projectPhotoIds,
  type ContractorProfile,
} from '@/lib/contractor-source';
import { ShareButton, type GalleryCard } from './contractor-profile';

export function contractorProjectCards(contractor: ContractorProfile): GalleryCard[] {
  const { slug, projects } = contractor;
  return projects.map(project => {
    const photos = projectPhotoIds(project);
    return {
      key: project.id,
      title: project.name,
      cover: photos[0] ? mediaUrl(slug, photos[0]) : null,
      items: photos.map(id => ({ src: mediaUrl(slug, id), kind: 'image' })),
      pageHref: contractorProjectUrl(slug, project.id),
      tags: project.tags,
    };
  });
}

export function contractorVideoCards({ slug, projects, videos }: ContractorProfile): GalleryCard[] {
  const url = (id: string) => mediaUrl(slug, id);
  return [
    ...videos.map(video => ({
      key: video.id, title: video.title, video: true,
      cover: video.thumbnail ? url(video.thumbnail) : null,
      items: video.file ? [{ src: url(video.file), kind: 'video' as const }] : [],
      href: video.url || undefined,
    })),
    ...projects.flatMap(project => project.videos.map((id, index) => ({
      key: id, title: project.videos.length > 1 ? `${project.name} · video ${index + 1}` : project.name, video: true,
      cover: project.cover ? url(project.cover) : null,
      items: [{ src: url(id), kind: 'video' as const }],
    }))),
  ];
}

export function ideabookPhotos(book: ContractorProfile['ideabooks'][number]) {
  return [...new Set(book.cover ? [book.cover, ...book.images] : book.images)];
}

export function contractorIdeabookCards(contractor: ContractorProfile): GalleryCard[] {
  return contractor.ideabooks.map(book => {
    const photos = ideabookPhotos(book);
    return {
      key: book.id,
      title: book.name,
      caption: `${photos.length} ${photos.length === 1 ? 'idea' : 'ideas'}`,
      cover: photos[0] ? mediaUrl(contractor.slug, photos[0]) : null,
      items: photos.map(id => ({ src: mediaUrl(contractor.slug, id), kind: 'image' })),
      pageHref: contractorIdeabookUrl(contractor.slug, book.id),
    };
  });
}

export function ContractorMobileContact({ contractor }: { contractor: ContractorProfile }) {
  const { phone, website, businessName } = contractor;
  if (!phone && !website) return null;
  return <div className="cp-mobile-contact">
    {phone
      ? <a className="btn dark" href={`tel:${phone}`}>Call {businessName}</a>
      : <a className="btn dark" href={website} target="_blank" rel="noopener noreferrer">Visit website ↗</a>}
  </div>;
}

export function ContractorCollectionHeader({ contractor, title, backHref, backLabel }: {
  contractor: ContractorProfile; title: string; backHref: string; backLabel: string;
}) {
  return <header className="cp-collection-header">
    <nav aria-label={backLabel}><Link href={backHref}>← {backLabel}</Link></nav>
    <div className="cp-project-heading"><h1>{title}</h1><ShareButton name={title}/></div>
    <Link className="cp-collection-owner" href={`/${contractor.slug}`}>
      {contractor.hasLogo && <img src={`/${contractor.slug}/logo`} alt=""/>}
      <span>{contractor.businessName}</span>
    </Link>
  </header>;
}
