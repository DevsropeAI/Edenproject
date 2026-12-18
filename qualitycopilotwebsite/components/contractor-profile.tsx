'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';

// Interactive pieces of the public contractor profile (/<slug>).

export type MediaItem = { src: string; kind: 'image' | 'video' };

export function CameraIcon() {
  return <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>;
}
function PlayIcon() {
  return <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="#000a" /><path d="M10 8l6 4-6 4z" fill="#fff" /></svg>;
}

/** Cover photo carousel with arrows, dots and swipe. */
export function CoverCarousel({ images, name }: { images: string[]; name: string }) {
  const [index, setIndex] = useState(0);
  const start = useRef<number | null>(null);
  if (!images.length) return <div className="cp-cover cp-cover-empty" aria-hidden="true" />;
  const go = (delta: number) => setIndex(i => (i + delta + images.length) % images.length);
  return (
    <div className="cp-cover" aria-roledescription="carousel" aria-label={`${name} cover photos`}
      onTouchStart={e => { start.current = e.touches[0].clientX; }}
      onTouchEnd={e => { if (start.current === null) return; const dx = e.changedTouches[0].clientX - start.current; if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1); start.current = null; }}>
      {images.map((src, i) => <img key={src} src={src} alt={`${name} cover photo ${i + 1}`} className={i === index ? 'active' : ''} loading={i === 0 ? 'eager' : 'lazy'} />)}
      {images.length > 1 && <>
        <button type="button" className="cp-arrow prev" aria-label="Previous photo" onClick={() => go(-1)}>‹</button>
        <button type="button" className="cp-arrow next" aria-label="Next photo" onClick={() => go(1)}>›</button>
        <div className="cp-dots">{images.map((src, i) => <button key={src} type="button" aria-label={`Show photo ${i + 1}`} aria-current={i === index} onClick={() => setIndex(i)} />)}</div>
      </>}
    </div>
  );
}

/** About text clamped to a few lines with Read More. */
export function ReadMore({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 280 || text.split('\n').length > 3;
  return <div>
    <p className={`cp-about${open || !long ? ' open' : ''}`}>{text}</p>
    {long && <button type="button" className="cp-link" onClick={() => setOpen(!open)}>{open ? 'Read Less ▴' : 'Read More ▾'}</button>}
  </div>;
}

export function ShareButton({ name }: { name: string }) {
  const [copied, setCopied] = useState(false);
  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: name, url });
      else { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    } catch { /* closed by the user */ }
  }
  return <button type="button" className="cp-action" onClick={share}>
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M4 12v7h16v-7M12 3v12M7 8l5-5 5 5" /></svg>
    {copied ? 'Link copied' : 'Share'}
  </button>;
}

/** Full-screen viewer for a project, video or ideabook. */
function Viewer({ title, items, start, onClose }: { title: string; items: MediaItem[]; start: number; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(start);
  useEffect(() => { dialog.current?.showModal(); }, []);
  const go = (delta: number) => setIndex(i => (i + delta + items.length) % items.length);
  const item = items[index];
  return (
    <dialog ref={dialog} className="cp-viewer" onClose={onClose} onClick={e => { if (e.target === dialog.current) dialog.current?.close(); }}
      onKeyDown={e => { if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); }}>
      <header><strong>{title}</strong><span>{index + 1} / {items.length}</span><button type="button" aria-label="Close" onClick={() => dialog.current?.close()}>×</button></header>
      <div className="cp-viewer-stage">
        {item.kind === 'video'
          ? <video key={item.src} src={item.src} controls autoPlay playsInline />
          : <img key={item.src} src={item.src} alt={`${title} ${index + 1}`} />}
        {items.length > 1 && <>
          <button type="button" className="cp-arrow prev" aria-label="Previous" onClick={() => go(-1)}>‹</button>
          <button type="button" className="cp-arrow next" aria-label="Next" onClick={() => go(1)}>›</button>
        </>}
      </div>
      {items.length > 1 && <div className="cp-viewer-thumbs">{items.map((thumb, i) => (
        <button key={thumb.src + i} type="button" aria-current={i === index} aria-label={`Show item ${i + 1}`} onClick={() => setIndex(i)}>
          {thumb.kind === 'video' ? <span className="cp-thumb-video"><PlayIcon /></span> : <img src={thumb.src} alt="" loading="lazy" />}
        </button>
      ))}</div>}
    </dialog>
  );
}

export type GalleryCard = {
  key: string; title: string; cover: string | null; items: MediaItem[];
  caption?: string; href?: string; video?: boolean; projectHref?: string; tags?: string[];
};

function Cards({ cards, columns, pageSize, emptyLabel, noun }: { cards: GalleryCard[]; columns: 2 | 3; pageSize: number; emptyLabel: string; noun: string }) {
  const [shown, setShown] = useState(pageSize);
  const [open, setOpen] = useState<GalleryCard | null>(null);
  if (!cards.length) return <p className="cp-muted">{emptyLabel}</p>;
  const remaining = cards.length - shown;
  return <>
    <div className={`cp-grid cols-${columns}`}>
      {cards.slice(0, shown).map(card => {
        const photos = card.items.filter(item => item.kind === 'image').length;
        const body = <>
          <span className="cp-card-media">
            {card.cover ? <img src={card.cover} alt={card.title} loading="lazy" /> : <span className="cp-card-empty" aria-hidden="true">{card.title.slice(0, 1)}</span>}
            {card.video && <span className="cp-play"><PlayIcon /></span>}
            {!card.video && !card.caption && photos > 0 && <span className="cp-count"><CameraIcon />{photos}</span>}
          </span>
          <span className="cp-card-title">{card.title}{card.projectHref && <span aria-hidden="true">↗</span>}</span>
          {card.caption && <span className="cp-card-caption">{card.caption}</span>}
        </>;
        if (card.projectHref) {
          return <Link key={card.key} className="cp-card cp-project-card" href={card.projectHref}>{body}</Link>;
        }
        if (card.href && !card.items.length) {
          return <a key={card.key} className="cp-card" href={card.href} target="_blank" rel="noopener noreferrer">{body}</a>;
        }
        return <button key={card.key} type="button" className="cp-card" disabled={!card.items.length} onClick={() => setOpen(card)}>{body}</button>;
      })}
    </div>
    {remaining > 0 && <div className="cp-more"><button type="button" className="cp-outline" onClick={() => setShown(shown + pageSize)}>Load Next {Math.min(pageSize, remaining)} {noun}</button></div>}
    {open && <Viewer title={open.title} items={open.items} start={0} onClose={() => setOpen(null)} />}
  </>;
}

/** "N Projects | N Videos" switcher with card grids. */
export function ProjectsAndVideos({ projects, videos }: { projects: GalleryCard[]; videos: GalleryCard[] }) {
  const [tab, setTab] = useState<'projects' | 'videos'>(projects.length || !videos.length ? 'projects' : 'videos');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const tags = new Map<string, string>();
  for (const project of projects) {
    for (const tag of project.tags ?? []) {
      const key = tag.toLowerCase();
      if (!tags.has(key)) tags.set(key, tag);
    }
  }
  const filtered = selectedTag === null ? projects : projects.filter(project =>
    project.tags?.some(tag => tag.toLowerCase() === selectedTag)
  );
  return <>
    <div className="cp-switch" role="tablist">
      <button type="button" role="tab" aria-selected={tab === 'projects'} onClick={() => setTab('projects')}>{projects.length} Project{projects.length === 1 ? '' : 's'}</button>
      <button type="button" role="tab" aria-selected={tab === 'videos'} onClick={() => setTab('videos')}>{videos.length} Video{videos.length === 1 ? '' : 's'}</button>
    </div>
    {tab === 'projects'
      ? <>
        {!!tags.size && <div className="cp-project-filters" aria-label="Filter projects by tag" role="group">
          <button type="button" aria-pressed={selectedTag === null} onClick={() => setSelectedTag(null)}>All projects</button>
          {Array.from(tags, ([key, label]) => (
            <button key={key} type="button" aria-pressed={selectedTag === key} onClick={() => setSelectedTag(key)}>{label}</button>
          ))}
        </div>}
        <Cards key={selectedTag === null ? 'all-projects' : 'tag:' + selectedTag}
          cards={filtered} columns={2} pageSize={6} emptyLabel="No projects to display." noun="Projects" />
      </>
      : <Cards key="videos" cards={videos} columns={2} pageSize={6} emptyLabel="No videos yet." noun="Videos" />}
  </>;
}

export function ProjectMediaGrid({ title, items }: { title: string; items: MediaItem[] }) {
  const [active, setActive] = useState<number | null>(null);
  if (!items.length) return <p className="cp-muted">No photos or videos for this project yet.</p>;
  return <>
    <div className="cp-project-gallery">
      {items.map((item, index) => <button type="button" key={item.src} onClick={() => setActive(index)}
        aria-label={item.kind === 'video' ? `Play project video ${index + 1}` : `View project photo ${index + 1}`}>
        {item.kind === 'video'
          ? <><video src={item.src} preload="none" muted playsInline/><span className="cp-play"><PlayIcon /></span></>
          : <img src={item.src} alt={`${title} · photo ${index + 1}`} loading="lazy"/>}
      </button>)}
    </div>
    {active !== null && <Viewer title={title} items={items} start={active} onClose={() => setActive(null)}/>}
  </>;
}

export function Ideabooks({ ideabooks }: { ideabooks: GalleryCard[] }) {
  return <Cards cards={ideabooks} columns={3} pageSize={6} emptyLabel="No ideabooks yet." noun="Ideabooks" />;
}
