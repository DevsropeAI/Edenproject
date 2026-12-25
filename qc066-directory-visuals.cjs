const fs=require('fs');
const assert=require('node:assert/strict');
const staged=new Map();

function edit(file,fn){
 const s=fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n');
 staged.set(file,fn(s));
}

function replace(s,a,b){
 assert.equal(s.split(a).length,2,'Anchor mismatch: '+a);
 return s.replace(a,()=>b);
}

// Website: reusable professional image carousel.

const carouselFile='qualitycopilotwebsite/components/qc-directory-photos.tsx';

assert.ok(!fs.existsSync(carouselFile));

staged.set(carouselFile,`'use client';

import Link from 'next/link';
import {useRef,useState} from 'react';

export function QcDirectoryPhotos({
 images,profile,name,hasLogo
}:{
 images:string[];
 profile:string;
 name:string;
 hasLogo:boolean;
}){
 const rail=useRef<HTMLDivElement>(null);
 const [index,setIndex]=useState(0);

 function move(next:number){
  const element=rail.current;
  if(!element)return;
  element.scrollTo({
   left:element.clientWidth*next,
   behavior:'smooth'
  });
 }

 return <div className="qc-directory-visual">
  {images.length>0?
   <div ref={rail} className="mobile-pro-photos"
    aria-label={name+' photos'}
    onScroll={event=>{
     const el=event.currentTarget;
     if(el.clientWidth)setIndex(Math.min(images.length-1,Math.round(el.scrollLeft/el.clientWidth)));
    }}>
    {images.map((image,i)=>
     <Link key={image} href={profile}
      aria-label={'Open '+name+', photo '+(i+1)}>
      <img src={image} alt="" loading="lazy"/>
     </Link>
    )}
   </div>:
   <div className="qc-directory-empty-photo"/>
  }
  {images.length>1&&<>
   <button type="button" className="qc-directory-arrow prev"
    aria-label="Previous photo" disabled={index===0}
    onClick={()=>move(index-1)}>‹</button>
   <button type="button" className="qc-directory-arrow next"
    aria-label="Next photo" disabled={index===images.length-1}
    onClick={()=>move(index+1)}>›</button>
   <div className="qc-directory-dots">
    {images.map((image,i)=>
     <button key={image} type="button"
      className={i===index?'active':''}
      aria-label={'Photo '+(i+1)}
      aria-current={i===index}
      onClick={()=>move(i)}/>
    )}
   </div>
  </>}
  <Link className="qc-directory-logo" href={profile}
   aria-label={'Open '+name+' profile'}>
   {hasLogo?
    <img src={profile+'/logo'} alt="" loading="lazy"/>:
    <span>{name.slice(0,1).toUpperCase()}</span>}
  </Link>
 </div>;
}
`);

edit('qualitycopilotwebsite/components/mobile-pros.tsx',s=>{
 s=replace(s,
  "import Link from 'next/link';",
  "import Link from 'next/link';\nimport { QcDirectoryPhotos } from './qc-directory-photos';"
 );

 const start=s.indexOf('{!!images.length && <div className="mobile-pro-photos"');
 const end=s.indexOf('<div className="mobile-pro-card-body">',start);
 assert.ok(start>=0&&end>start);

 s=s.slice(0,start)+
 '<QcDirectoryPhotos images={images} profile={profile} name={pro.name} hasLogo={pro.hasLogo}/>\n          '+
 s.slice(end);

 s=replace(s,
  '{pro.hasLogo && <img src={`${profile}/logo`} alt="" loading="lazy" />}',
  ''
 );

 s=replace(s,
  '{!!pro.areas.length && <p>Serves {pro.areas.join(\', \')}</p>}',
  `{pro.description && <p className="qc-directory-detail">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
     <rect x="3" y="7" width="18" height="14" rx="2"/>
     <path d="M8 7V4h8v3M3 13h18"/>
    </svg>
    <span>{pro.description}</span>
   </p>}
   {!!pro.areas.length && <p className="qc-directory-detail">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
     <path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/>
     <circle cx="12" cy="10" r="2.5"/>
    </svg>
    <span>{pro.areas.join(', ')}</span>
   </p>}`
 );

 s=replace(s,
  '<div className="qc-pro-card-actions"><Link className="btn outline" href={profile}>View profile</Link><Link className="btn dark" href={`${profile}?contact=1`}>Send Message</Link></div>',
  `<div className="qc-pro-card-actions">
   <Link className="btn dark" href={\`\${profile}?contact=1\`}>
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
     <rect x="3" y="5" width="18" height="14" rx="2"/>
     <path d="m3 6 9 7 9-7"/>
    </svg>
    Send Message
   </Link>
  </div>`
 );

 return s;
});

// Match full-width photo proportions and logo overlap.

edit('qualitycopilotwebsite/components/mobile-pros-v2.css',s=>s+`

/* QC066 directory card refinement */

.mobile-pros .qc-directory-visual {
 position:relative;
 padding-bottom:24px;
}

.mobile-pros .qc-directory-visual .mobile-pro-photos {
 display:flex;
 gap:0;
 overflow-x:auto;
 scroll-snap-type:x mandatory;
 scrollbar-width:none;
}

.mobile-pros .qc-directory-visual .mobile-pro-photos::-webkit-scrollbar {
 display:none;
}

.mobile-pros .qc-directory-visual .mobile-pro-photos a {
 display:block;
 flex:0 0 100%;
 aspect-ratio:2.1;
 scroll-snap-align:start;
}

.mobile-pros .qc-directory-visual .mobile-pro-photos img {
 display:block;
 width:100%;
 height:100%;
 object-fit:cover;
 border-radius:0;
}

.qc-directory-empty-photo {
 height:52px;
 background:#f5f5f5;
}

.mobile-pros .qc-directory-logo {
 position:absolute;
 bottom:0;
 left:16px;
 width:48px;
 height:48px;
 display:grid;
 place-items:center;
 overflow:hidden;
 background:#fff;
 border:2px solid #fff;
 border-radius:50%;
 box-shadow:0 0 0 1px #ddd;
 color:#444;
 font-size:20px;
 font-weight:600;
 z-index:2;
}

.qc-directory-logo img {
 width:100%;
 height:100%;
 object-fit:contain;
}

.qc-directory-arrow {
 position:absolute;
 top:calc((100% - 24px)/2);
 transform:translateY(-50%);
 width:32px;
 height:32px;
 display:grid;
 place-items:center;
 border:0;
 border-radius:50%;
 background:rgba(0,0,0,.45);
 color:#fff;
 font-size:26px;
 cursor:pointer;
}

.qc-directory-arrow.prev {left:10px;}
.qc-directory-arrow.next {right:10px;}
.qc-directory-arrow:disabled {visibility:hidden;}

.qc-directory-dots {
 position:absolute;
 bottom:36px;
 left:50%;
 transform:translateX(-50%);
 display:flex;
 gap:5px;
}

.qc-directory-dots button {
 width:7px;
 height:7px;
 padding:0;
 border:0;
 border-radius:50%;
 background:rgba(255,255,255,.55);
 cursor:pointer;
}

.qc-directory-dots button.active {
 background:#fff;
}

.mobile-pros .qc-directory-detail {
 display:flex;
 align-items:flex-start;
 gap:8px;
 margin:12px 0;
 font-size:14px;
 line-height:1.5;
}

.qc-directory-detail svg {
 flex:0 0 18px;
 width:18px;
 height:18px;
 margin-top:2px;
 color:#666;
}

.qc-directory-detail span {
 display:-webkit-box;
 -webkit-box-orient:vertical;
 -webkit-line-clamp:2;
 overflow:hidden;
}

.mobile-pros .qc-pro-card-actions .btn.dark {
 width:100%;
 min-height:42px;
 gap:8px;
 font-size:15px;
 font-weight:500;
 background:#000;
 border-color:#000;
 color:#fff;
}

@media(max-width:767px){
 .mobile-pros .mobile-pro-card-body {
  padding:8px 16px 16px;
 }
 .mobile-pros .mobile-pro-results {
  gap:16px;
 }
}
`);

// Native cards: use the public website logo route
// rather than the unconfirmed backend /logo endpoint.

const folder='features/home/presentation/screens/';

for(const root of ['lib/','customer_app/lib/']){
 edit(root+folder+'qc_directory_card.dart',s=>{
  const anchor="final profile = '$base/public-contractors/$slug';";

  s=replace(s,anchor,anchor+`
    const website = String.fromEnvironment(
      'EDEN_WEBSITE_URL',
      defaultValue: 'https://qualitycopilot.ca',
    );
    final logoUrl =
        '\${website.replaceFirst(RegExp(r'/+$'), '')}/$slug/logo';
  `);

  s=replace(s,"'$profile/logo',",'logoUrl,');
  return s;
 });
}

// Contractor header already has the exact public slug.
// Use that directly and include the recipient company name.

edit('lib/'+folder+'contractor_public_profile.dart',s=>{
 const start=s.indexOf('class QcProfileHeader');
 assert.ok(start>=0);
 let header=s.slice(start);

 const a=header.indexOf('final uri = Uri.tryParse(profileUrl);');
 assert.ok(a>=0);

 const b=header.indexOf('qcSendMessage(',a);
 assert.ok(b>a);

 const c=header.indexOf(');',b);
 assert.ok(c>b);

 header=header.slice(0,a)+
 "qcSendMessage(context, slug, businessName: _text(p['businessName']));"+
 header.slice(c+2);

 return s.slice(0,start)+header;
});

for(const [file,content] of staged){
 fs.writeFileSync(file,content,'utf8');
 console.log('Updated '+file);
}