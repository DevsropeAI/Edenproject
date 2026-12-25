const fs=require('fs');

function edit(file,transform){
  const original=fs.readFileSync(file,'utf8');
  const next=transform(original.replace(/\r\n/g,'\n'));
  if(next===original)throw new Error('No change: '+file);
  fs.writeFileSync(file,next);
}

function once(text,oldValue,newValue){
  if(text.split(oldValue).length!==2)throw new Error('Expected one match: '+oldValue.slice(0,100));
  return text.replace(oldValue,newValue);
}

edit('qualitycopilotwebsite/app/[slug]/page.tsx',s=>{
  s=once(s,"import '@/components/profile-refinement.css';","import '@/components/profile-refinement.css';\nimport '@/components/profile-header-v2.css';\nimport {ProfileHeaderActions} from '@/components/profile-header-actions';\nimport {ProfileSectionTabs} from '@/components/profile-section-tabs';");
  s=once(s,"    ['about', 'About Us', Boolean(c.about)],\n    ['projects', 'Projects', projects.length > 0 || videos.length > 0],","    ['projects', 'Projects', projects.length > 0 || videos.length > 0],\n    ['about', 'About Us', Boolean(c.about)],\n    ['services', 'Services', c.services.length > 0 || services.length > 0],\n    ['areas', 'Areas', c.areas.length > 0],");
  s=once(s,"    ['business', 'Business', true],\n    ['services', 'Services', c.services.length > 0 || services.length > 0],\n    ['areas', 'Areas', c.areas.length > 0],","    ['business', 'Business', true],");
  s=once(s,'<a className="cp-meta" href="#reviews">','<a className="cp-meta qc-rating-desktop" href="#reviews">');
  s=once(s,'<p className="cp-meta">{[','<p className="cp-meta qc-header-stats">{[');
  s=once(s,'          {c.mainServices.length > 0',`          <a className="qc-rating-mobile" href="#reviews">
            {averageRating&&<span className="qc-rating-number">{averageRating}</span>}
            <span className="qc-rating-stars" aria-label={averageRating?averageRating+' out of 5 stars':'Not yet rated'}>
              {Array.from({length:5},(_,i)=><svg key={i} viewBox="0 0 24 24" fill={i<Math.round(Number(averageRating??0))?'currentColor':'#e8e2d3'} aria-hidden="true"><path d="m12 2 3 6.4 7 .9-5.1 5 1.2 7-6.1-3.3-6.1 3.3 1.2-7-5.1-5 7-.9z"/></svg>)}
            </span>
            <span>{plural(c.reviews.length,'Review')}</span>
          </a>
          {c.address&&<p className="qc-profile-location">{c.address}</p>}
          {c.mainServices.length > 0`);
  s=once(s,'        <ShareButton name={c.businessName} />','        <ProfileHeaderActions slug={c.slug} name={c.businessName} website={c.website}/>\n        <div className="qc-desktop-profile-actions"><ShareButton name={c.businessName} />');
  s=once(s,'{c.phone && <a className="cp-action" href={`tel:${c.phone}`}>Call</a>}','{c.phone && <a className="cp-action" href={`tel:${c.phone}`}>Call</a>}</div>');
  s=once(s,'      <nav className="cp-tabs cp-responsive-tabs" aria-label="Profile sections">\n        {sections.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}\n      </nav>','      <ProfileSectionTabs sections={sections}/>');
  return s;
});

edit('qualitycopilotwebsite/components/contractor-collections.tsx',s=>{
  s=once(s,"import { ContractorListSearch } from './contractor-list-search';","import { ContractorListSearch } from './contractor-list-search';\nimport {HighlightVideo} from './highlight-video';");
  s=once(s,'  return <section className="qc-main-profile-video" aria-label="Main profile video">\n    <div className="qc-main-video-player">{player}</div>\n    <h3>{video.title}</h3>\n  </section>;',`  const thumbnail=video.thumbnail?mediaUrl(contractor.slug,video.thumbnail):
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
  </section>;`);
  return s;
});

console.log('Mobile profile header and highlight video updated.');