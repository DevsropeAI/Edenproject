'use client';

import Link from 'next/link';
import type { Idea } from '@/lib/discovery';
import { useSite } from './site-shell';

export function IdeaGrid({ ideas, savedOnly = false }: { ideas: Idea[]; savedOnly?: boolean }) {
  const { saved, toggleSaved } = useSite();
  const visible = savedOnly ? ideas.filter(idea => saved.includes(idea.id)) : ideas;
  if (!visible.length) return <p className="discovery-empty">{savedOnly ? <>Your saved ideas will appear here. <Link href="/ideas">Explore ideas</Link></> : 'No project ideas found.'}</p>;
  return <div className="discovery-ideas">{visible.map(idea => {
    const selected = saved.includes(idea.id);
    return <article className="discovery-idea" key={idea.id}>
      <div className="discovery-idea-photo">
        <Link href={idea.href}><img src={idea.image} alt={idea.title} loading="lazy" /></Link>
        <button className="discovery-save" type="button" aria-label={`${selected ? 'Remove saved idea' : 'Save idea'}: ${idea.title}`} aria-pressed={selected} onClick={() => toggleSaved(idea.id)}>
          <svg viewBox="0 0 24 24" fill={selected ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M20.8 4.6a5.4 5.4 0 0 0-7.7 0L12 5.7l-1.1-1.1a5.4 5.4 0 0 0-7.7 7.7L12 21l8.8-8.7a5.4 5.4 0 0 0 0-7.7Z" /></svg>
        </button>
      </div>
      <h3><Link href={idea.href}>{idea.title}</Link></h3>
      {idea.professional && <Link className="discovery-credit" href={`/${idea.professional.slug}`}>{idea.professional.name}</Link>}
    </article>;
  })}</div>;
}
