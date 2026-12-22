import Link from 'next/link';
import {
  contractorIdeabookUrl, contractorProjectUrl, mediaUrl, projectPhotoIds,
  type ContractorProfile,
} from '@/lib/contractor-source';
import { ShareButton, type GalleryCard, type LinkedVideo } from './contractor-profile';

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

function youtubeItem(id: string, title?: string): LinkedVideo {
  return {
    src: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1`,
    kind: 'youtube',
    title,
    playbackUrl: `https://www.youtube.com/watch?v=${id}`,
    thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
  };
}

function driveItem(value: string, title?: string, thumbnail?: string): LinkedVideo | null {
  if (!URL.canParse(value)) return null;
  const url = new URL(value);
  if (url.origin !== 'https://drive.google.com' || url.username || url.password) return null;
  const id = url.pathname.match(/^\/file\/d\/([A-Za-z0-9_-]+)(?:\/(?:view|preview|edit))?\/?$/)?.[1] ??
    (url.pathname === '/open' || url.pathname === '/uc' ? url.searchParams.get('id') : null);
  const key = url.searchParams.get('resourcekey');
  if (!id || !/^[A-Za-z0-9_-]{10,200}$/.test(id) || (key !== null && !/^[A-Za-z0-9_-]{1,200}$/.test(key))) return null;
  const file = `https://drive.google.com/file/d/${id}`;
  const query = key ? `?resourcekey=${key}` : '';
  return { kind: 'drive', src: file + '/preview' + query, playbackUrl: file + '/view' + query, title, thumbnail };
}

export function projectLinkedVideoItems(project: ContractorProfile['projects'][number], cover?: string) {
  const items = [
    ...project.youtubeIds.map(id => youtubeItem(id)),
    ...project.driveVideoUrls.map(url => driveItem(url, undefined, cover)).filter((item): item is LinkedVideo => item !== null),
  ];
  return items.map((item, index) => ({
    ...item, title: `${project.name} · Video${items.length > 1 ? ` ${index + 1}` : ''}`,
  }));
}

export function contractorProjectCards(contractor: ContractorProfile): GalleryCard[] {
  const { slug, projects } = contractor;
  return projects.map(project => {
    const photos = projectPhotoIds(project);
    const linkedVideos = projectLinkedVideoItems(project);
    const videoCount = linkedVideos.length + project.videos.length;
    return {
      key: project.id,
      title: project.name,
      cover: photos[0] ? mediaUrl(slug, photos[0]) : linkedVideos[0]?.thumbnail ?? null,
      items: photos.map(id => ({ src: mediaUrl(slug, id), kind: 'image' })),
      ...(videoCount ? {caption: `${photos.length} ${photos.length === 1 ? 'photo' : 'photos'} · ${videoCount} ${videoCount === 1 ? 'video' : 'videos'}`} : {}),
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
      const linked = youtube ? youtubeItem(youtube, video.title) : driveItem(video.url, video.title);
      return {
        key: video.id, title: video.title, video: true,
        cover: video.thumbnail ? url(video.thumbnail) : linked?.thumbnail ?? null,
        items: linked ? [linked] : video.file ? [{ src: url(video.file), kind: 'video' as const }] : [],
        href: video.url || undefined,
      };
    }),
    ...projects.flatMap(project => project.videos.map((id, index) => ({
      key: id, title: project.videos.length > 1 ? `${project.name} · video ${index + 1}` : project.name, video: true,
      cover: project.cover ? url(project.cover) : null,
      items: [{ src: url(id), kind: 'video' as const }],
    }))),
    ...projects.flatMap(project => projectLinkedVideoItems(project).map(item => ({
      key: `${project.id}:${item.src}`, title: item.title ?? project.name, video: true,
      cover: projectPhotoIds(project)[0] ? url(projectPhotoIds(project)[0]) : item.thumbnail ?? null, items: [item],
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
