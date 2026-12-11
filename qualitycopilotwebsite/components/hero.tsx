'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { data } from '@/lib/data';
import { Button, Steps } from './shared';
import { Search } from './projects';

export function Hero() {
  const [index, setIndex] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  function openVideo() {
    dialog.current?.showModal();
    video.current?.play().catch(() => { /* autoplay blocked: controls stay visible */ });
  }
  const slide = data.hero[index];
  return <>
    <section className="hero" aria-label="Featured home design ideas">
      <img className="hero-bg" src={slide.image} alt={['Contemporary home and lush landscaped garden', 'Modern family home exterior', 'Organic modern kitchen'][index]} fetchPriority="high" />
      <div className="hero-copy"><div className="eyebrow">Design · Build · Learn · Grow</div><h1>Real Home Ideas,<br />Projects &amp; <em>Training.</em></h1><p>Explore beautiful home projects, connect with trusted professionals, learn practical skills and start your own home design business.</p><div className="actions"><Button href="/projects">Explore Projects →</Button><button className="btn ghost" onClick={openVideo}>▷ &nbsp; Watch How It Works</button></div></div>
      <Link className="hero-card" href={['/categories/outdoor', '/categories/exteriors', '/categories/kitchens'][index]}><strong>{slide.label}<span>↗</span></strong><img src={slide.preview} alt={`${slide.label} project preview`} /></Link>
      <Search hero />
      <div className="hero-controls"><span className="counter" aria-live="polite">{String(index + 1).padStart(2, '0')} / {String(data.hero.length).padStart(2, '0')}</span><button className="icon-button" onClick={() => setIndex((index + data.hero.length - 1) % data.hero.length)} aria-label="Previous hero slide">‹</button><button className="icon-button" onClick={() => setIndex((index + 1) % data.hero.length)} aria-label="Next hero slide">›</button></div>
    </section>
    <dialog ref={dialog} className="video-dialog" aria-labelledby="how-it-works-title" onClose={() => { if (video.current) { video.current.pause(); video.current.currentTime = 0; } }} onClick={event => { if (event.target === dialog.current) dialog.current?.close(); }}><button className="dialog-close icon-button" aria-label="Close" onClick={() => dialog.current?.close()}>×</button><h2 id="how-it-works-title">How It Works</h2><video ref={video} className="how-video" src="/videos/how-it-works.mp4" poster="/videos/how-it-works-poster.jpg" controls playsInline preload="metadata" /><p style={{ marginTop: 16 }}>Explore projects and find inspiration. Browse professionals or learn practical skills through our training pathway.</p><Steps /><div className="actions"><Link href="/training" className="btn" onClick={() => dialog.current?.close()}>Explore Training →</Link></div></dialog>
  </>;
}
