import Link from 'next/link';
import { ProfileEngagement } from './profile-engagement';
import './profile-refinement.css';
import {
  contractorIdeabookUrl, contractorProjectUrl, mediaUrl, projectPhotoIds,
  type ContractorListCategory, type ContractorProfile, type ContractorProject,
} from '@/lib/contractor-source';
import { MediaThumbnail, ShareButton, type GalleryCard, type LinkedVideo, type MediaItem } from './contractor-profile';
import { ContractorListSearch } from './contractor-list-search';
import {HighlightVideo} from './highlight-video';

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

function driveItem(value: string, title?: string): LinkedVideo | null {
  if (!URL.canParse(value)) return null;
  const url = new URL(value);
  if (url.origin !== 'https://drive.google.com' || url.username || url.password) return null;
  const id = url.pathname.match(/^\/file\/d\/([A-Za-z0-9_-]+)(?:\/(?:view|preview|edit))?\/?$/)?.[1] ??
    (url.pathname === '/open' || url.pathname === '/uc' ? url.searchParams.get('id') : null);
  const key = url.searchParams.get('resourcekey');
  if (!id || !/^[A-Za-z0-9_-]{10,200}$/.test(id) || (key !== null && !/^[A-Za-z0-9_-]{1,200}$/.test(key))) return null;
  const file = `https://drive.google.com/file/d/${id}`;
  const query = key ? `?resourcekey=${key}` : '';
  const thumbnail = new URL('https://drive.google.com/thumbnail');
  thumbnail.searchParams.set('id', id);
  thumbnail.searchParams.set('sz', 'w800');
  if (key) thumbnail.searchParams.set('resourcekey', key);
  return { kind: 'drive', src: file + '/preview' + query, playbackUrl: file + '/view' + query, title, thumbnail: thumbnail.href };
}

export function MainProfileVideo({contractor}:{contractor:ContractorProfile}){
  const video=contractor.videos.find(item=>item.id===contractor.mainVideoId);

  if(!video)return null;

  const youtubeId=youtubeVideoId(video.url);
  const drive=driveItem(video.url,video.title);

  let player;

  if(video.file){
    player=<video
      controls
      playsInline
      preload="metadata"
      poster={video.thumbnail?mediaUrl(contractor.slug,video.thumbnail):undefined}
      src={mediaUrl(contractor.slug,video.file)}
    />;
  }else if(youtubeId){
    player=<iframe
      title={video.title}
      src={'https://www.youtube-nocookie.com/embed/'+youtubeId+'?playsinline=1'}
      loading="lazy"
      allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
      allowFullScreen
    />;
  }else if(drive){
    player=<iframe
      title={video.title}
      src={drive.src}
      loading="lazy"
      allowFullScreen
    />;
  }else if(URL.canParse(video.url)&&new URL(video.url).protocol==='https:'){
    player=<a className="qc-main-video-link"
      href={video.url}
      target="_blank"
      rel="noopener noreferrer">
      {video.thumbnail&&<img
        src={mediaUrl(contractor.slug,video.thumbnail)}
        alt=""
      />}
      <span>▶ Play video</span>
    </a>;
  }else{
    return null;
  }

  const thumbnail=video.thumbnail?mediaUrl(contractor.slug,video.thumbnail):
    youtubeId?'https://i.ytimg.com/vi/'+youtubeId+'/hqdefault.jpg':
    contractor.coverImages[0]?mediaUrl(contractor.slug,contractor.coverImages[0]):drive?.thumbnail||'';
  const source=video.file?mediaUrl(contractor.slug,video.file):
    youtubeId?'https://www.youtube-nocookie.com/embed/'+youtubeId+'?autoplay=1&playsinline=1':
    drive?.src||video.url;
  const kind=video.file?'file':youtubeId?'youtube':drive?'drive':'external';
  return <section className="qc-main-profile-video" aria-label="Main profile video">
    <div className="qc-desktop-highlight">
      <div className="qc-main-video-player">{player}</div>
      <h3>{video.title}</h3>
    </div>
    <div className="qc-mobile-highlight">
      <HighlightVideo title={video.title} thumbnail={thumbnail} source={source} kind={kind}/>
    </div>
  </section>;
}

export function projectLinkedVideoItems(project: ContractorProfile['projects'][number]) {
  const items = [
    ...project.youtubeIds.map(id => youtubeItem(id)),
    ...project.driveVideoUrls.map(url => driveItem(url)).filter((item): item is LinkedVideo => item !== null),
  ];
  return items.map((item, index) => ({
    ...item, title: `${project.name} · Video${items.length > 1 ? ` ${index + 1}` : ''}`,
  }));
}

type ProjectGalleryItem = MediaItem & { key: string; preview?: string; projectName: string };

export function contractorProjectMedia(slug: string, project: ContractorProject): ProjectGalleryItem[] {
  const photos = projectPhotoIds(project);
  const cover = photos[0] ? mediaUrl(slug, photos[0]) : undefined;
  const projectName = project.name;
  return [
    ...photos.map(id => ({ key: `${project.id}:media:${id}`, kind: 'image' as const, src: mediaUrl(slug, id), title: project.photoTitles[id], projectName })),
    ...project.videos.map(id => ({ key: `${project.id}:media:${id}`, kind: 'video' as const, src: mediaUrl(slug, id), preview: cover, projectName })),
    ...projectLinkedVideoItems(project).map(item => {
      const parts = new URL(item.src).pathname.split('/');
      const id = parts[item.kind === 'drive' ? 3 : 2];
      return { ...item, key: `${project.id}:${item.kind}:${id}`, preview: item.thumbnail, projectName };
    }),
  ];
}

export function contractorListMedia(contractor: ContractorProfile, category: ContractorListCategory) {
  const projects = category.projectIds.flatMap(id => {
    const project = contractor.projects.find(candidate => candidate.id === id);
    return project ? [project] : [];
  });
  const groups = projects.map(project => contractorProjectMedia(contractor.slug, project));
  const ordered = [];
  for (let index = 0; index < Math.max(0, ...groups.map(group => group.length)); index++) {
    for (const group of groups) if (group[index]) ordered.push(group[index]);
  }
  const byKey = new Map(ordered.map(item => [item.key, item]));
  const keys = [...new Set([...category.featuredKeys, ...byKey.keys()])];
  return { projects, items: keys.flatMap(key => { const item = byKey.get(key); return item ? [item] : []; }) };
}

export const contractorListUrl = (slug: string, id: string) => `/${slug}/lists/${id}`;

export function ContractorListPreviews({ contractor }: { contractor: ContractorProfile }) {
  const lists = contractor.listCategories.flatMap(category => {
    const { items, projects } = contractorListMedia(contractor, category);
    if (!items.length) return [];
    const href = contractorListUrl(contractor.slug, category.id);
    const content = <section className="cp-list-preview" aria-labelledby={`list-${category.id}`}>
      <div className="cp-section-heading">
        <h3 id={`list-${category.id}`}>{category.name}</h3>
        <Link href={href}>View all <span aria-hidden="true">›</span><span className="cp-list-sr-only"> {category.name}</span></Link>
      </div>
      <div className="cp-list-preview-tiles" style={{ '--tiles': Math.min(items.length, 4) } as React.CSSProperties}>
        {items.slice(0, 4).map((item, index) => {
          const image = item.kind === 'image' ? item.src : item.preview;
          return <Link key={item.key} href={`${href}?media=${index + 1}`} aria-label={item.title || `${item.projectName} ${item.kind === 'image' ? 'photo' : 'video'}`}>
            {image && <MediaThumbnail key={image} src={image} />}
            {item.kind !== 'image' && <span aria-hidden="true">▶</span>}
          </Link>;
        })}
      </div>
    </section>;
    return [{ id: category.id, name: category.name, searchText: [category.name, ...projects.map(project => project.name)].join(' ').toLowerCase(), content }];
  });
  return lists.length ? <ContractorListSearch lists={lists} /> : null;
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
        cover: linked?.thumbnail ?? (video.thumbnail ? url(video.thumbnail) : null),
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
      cover: item.thumbnail ?? null, items: [item],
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
  return <div className="cp-mobile-contact qc-message-contact">
    <ProfileEngagement slug={contractor.slug} businessName={contractor.businessName} kind="messages"/>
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
