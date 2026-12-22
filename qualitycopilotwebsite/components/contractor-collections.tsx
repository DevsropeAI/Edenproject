import Link from 'next/link';
import {
  contractorIdeabookUrl, contractorProjectUrl, mediaUrl, projectPhotoIds,
  type ContractorProfile,
} from '@/lib/contractor-source';
import { ShareButton, type GalleryCard, type MediaItem } from './contractor-profile';

function youtubeVideoId(value: string) {
  if (!URL.canParse(value)) return null;
  const url = new URL(value);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const [, section, segment] = url.pathname.split('/');
  let id: string | null | undefined;
  if (url.hostname === 'youtu.be') {
    id = section;
  } else if (['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'www.youtube-nocookie.com', 'youtube-nocookie.com'].includes(url.hostname)) {
    id = section === 'watch' ? url.searchParams.get('v') : ['shorts', 'live', 'embed'].includes(section) ? segment : null;
  }
  return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
}

function youtubeItem(id: string, title?: string): Extract<MediaItem, {kind:'youtube'}> {
  return {
    src: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1`,
    kind: 'youtube',
    title,
    playbackUrl: `https://www.youtube.com/watch?v=${id}`,
    thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
  };
}

export function projectYoutubeItems(project: ContractorProfile['projects'][number]) {
  return project.youtubeIds.map((id, index) => youtubeItem(id,
    `${project.name}${project.youtubeIds.length > 1 ? ` · Video ${index + 1}` : ' · Video'}`));
}

export function contractorProjectCards(contractor: ContractorProfile): GalleryCard[] {
  const { slug, projects } = contractor;
  return projects.map(project => {
    const photos = projectPhotoIds(project);
    return {
      key: project.id,
      title: project.name,
      cover: photos[0] ? mediaUrl(slug, photos[0]) : projectYoutubeItems(project)[0]?.thumbnail ?? null,
      items: photos.map(id => ({ src: mediaUrl(slug, id), kind: 'image' })),
      ...(project.youtubeIds.length || project.videos.length
        ? {caption: `${photos.length} ${photos.length === 1 ? 'photo' : 'photos'} · ${project.youtubeIds.length + project.videos.length} ${project.youtubeIds.length + project.videos.length === 1 ? 'video' : 'videos'}`} : {}),
      pageHref: contractorProjectUrl(slug, project.id),
      tags: project.tags,
    };
  });
}

export function contractorVideoCards({ slug, projects, videos }: ContractorProfile): GalleryCard[] {
  const url = (id: string) => mediaUrl(slug, id);
  return [
    ...videos.map(video => {
      const youtube = youtubeVideoId(video.url);
      return {
        key: video.id, title: video.title, video: true,
        cover: video.thumbnail ? url(video.thumbnail) : youtube ? `https://i.ytimg.com/vi/${youtube}/hqdefault.jpg` : null,
        items: youtube ? [youtubeItem(youtube, video.title)] : video.file ? [{ src: url(video.file), kind: 'video' as const }] : [],
        href: video.url || undefined,
      };
    }),
    ...projects.flatMap(project => project.videos.map((id, index) => ({
      key: id, title: project.videos.length > 1 ? `${project.name} · video ${index + 1}` : project.name, video: true,
      cover: project.cover ? url(project.cover) : null,
      items: [{ src: url(id), kind: 'video' as const }],
    }))),
    ...projects.flatMap(project => projectYoutubeItems(project).map(item => ({
      key: `${project.id}:${item.src}`, title: item.title ?? project.name, video: true,
      cover: project.cover ? url(project.cover) : item.thumbnail ?? null, items: [item],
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
