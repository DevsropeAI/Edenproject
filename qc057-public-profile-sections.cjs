const fs=require('fs');
const assert=require('node:assert/strict');
const staged=new Map();

function edit(file,fn){
 const original=fs.readFileSync(file,'utf8');
 const next=fn(original.replace(/\r\n/g,'\n'));
 staged.set(file,next);
}

function replace(s,a,b){
 assert.equal(s.split(a).length,2,'Anchor mismatch: '+a);
 return s.replace(a,b);
}

// 1. Complete admin awards section registration.

edit('admin/app/showcase-actions.js',s=>{
 return replace(s,
 "['profile','business','projects','videos','credentials','ideabooks','list-categories','services','areas','reviews','summary'].includes(body.section)",
 "['profile','business','projects','videos','credentials','awards','ideabooks','list-categories','services','areas','reviews','summary'].includes(body.section)");
});

// 2. Update existing entity contract test.

edit('backend/contractor-showcase.test.mjs',s=>{
 return replace(s,
 "assert.deepEqual(Object.keys(entities),['projects','videos','credentials','ideabooks']);",
 "assert.deepEqual(Object.keys(entities),['projects','videos','awards','credentials','ideabooks']);");
});

// 3. Website public awards data.

edit('qualitycopilotwebsite/lib/contractor-source.ts',s=>{
 s=replace(s,
 '  credentials: { name: string; badge: string | null }[];',
 '  awards: { id: string; name: string; image: string | null }[];\n  credentials: { name: string; badge: string | null }[];');
 return replace(s,
 '    credentials: list(raw.credentials).map(item => ({ name: text(item?.name), badge: id(item?.badge) })),',
 '    awards: list(raw.awards).map(item => ({ id: text(item?.id), name: text(item?.name), image: id(item?.image) })).filter(item => item.id && item.name),\n    credentials: list(raw.credentials).map(item => ({ name: text(item?.name), badge: id(item?.badge) })),');
});

// 4. Website profile sections.

edit('qualitycopilotwebsite/app/[slug]/page.tsx',s=>{
 s=replace(s,
 "    ['credentials', 'Credentials', c.credentials.length > 0],",
 "    ['awards', 'Awards', c.awards.length > 0],\n    ['credentials', 'Credentials', c.credentials.length > 0],");

 s=replace(s,
 '<h2>{plural(projects.length, \'Project\')}</h2><Link href={`/${slug}/projects`}>View all ›</Link>',
 '<h2>{plural(projects.length, \'Project\')} for {c.businessName}</h2><Link href={`/${slug}/projects`}>View all ›</Link>');

 s=replace(s,
 '<h2>Business Details</h2>',
 '<h2 className="cp-desktop-only">Business Details</h2>');

 s=replace(s,
 '<div><dt>Business Name</dt><dd>{c.businessName}</dd></div>',
 '<div className="cp-desktop-only"><dt>Business Name</dt><dd>{c.businessName}</dd></div>');

 s=replace(s,
 '<div><dt>Followers</dt><dd>{plural(c.stats.totalFollowers, \'Follower\')}</dd></div>',
 '<div className="cp-desktop-only"><dt>Followers</dt><dd>{plural(c.stats.totalFollowers, \'Follower\')}</dd></div>');

 s=replace(s,
 '<div><dt>Business Category</dt>',
 '<div><dt>Category</dt>');

 s=replace(s,
 '<div><dt>Socials</dt><dd className="cp-socials">',
 '<div className="qc-social-row"><dt className="cp-desktop-only">Socials</dt><dd className="cp-socials">');

 s=replace(s,
 '{c.credentials.length > 0 && <section id="credentials"',
 `{c.awards.length > 0 && <section id="awards" className="cp-section">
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

      {c.credentials.length > 0 && <section id="credentials"`);

 s=replace(s,
 '<h2 id="profile-reviews-heading">{plural(c.reviews.length, \'Review\')}</h2>',
 '<h2 id="profile-reviews-heading">{plural(c.reviews.length, \'Review\')} for {c.businessName}</h2>');

 s=replace(s,
 '<small className="cp-meta">Shared by Quality Copilot</small>',
 '');

 s=replace(s,
 '<h3>{review.reviewerName}</h3>',
 `<div className="qc-review-author">
              <span className="qc-review-avatar" aria-hidden="true">{review.reviewerName.slice(0,1).toUpperCase()}</span>
              <h3>{review.reviewerName}</h3>
            </div>`);

 s=replace(s,
 "  if (name === 'instagram')",
 `  if (name === 'linkedin') return <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M4 9h4v12H4zM6 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4M11 9h4v2c1-2 6-4 6 3v7h-4v-6c0-4-2-3-2 0v6h-4z"/></svg>;
  if (name === 'youtube') return <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="4"/><path d="m10 8 6 4-6 4z" fill="white"/></svg>;
  if (name === 'instagram')`);

 return s;
});

// 5. Both Flutter applications.
// Shared Flutter widgets only: no browser-specific dependencies.

for(const file of [
 'lib/features/home/presentation/screens/contractor_public_profile.dart',
 'customer_app/lib/features/home/presentation/screens/contractor_public_profile.dart'
]){
 edit(file,s=>{
  for(const listName of ['services','areas']){
   const pattern=new RegExp(
    'Wrap\\(\\s*spacing: 24,\\s*runSpacing: 8,\\s*children: '+listName+'\\.map\\(\\(s\\) => Text\\(s\\)\\)\\.toList\\(\\),\\s*\\)'
   );
   assert.ok(pattern.test(s),'Missing list '+listName);
   s=s.replace(pattern,`Column(
     crossAxisAlignment: CrossAxisAlignment.start,
     children: ${listName}.map((s) => Padding(
       padding: const EdgeInsets.only(bottom: 12),
       child: Text(s, style: const TextStyle(
         fontSize: 16,
         height: 1.45,
         color: Color(0xFF292929),
       )),
     )).toList(),
   )`);
  }

  const credentials=/^(\s*)final credentials = ([^;\n]+);/m;
  assert.ok(credentials.test(s),'Missing credentials declaration '+file);

  s=s.replace(credentials,(match,indent,expression)=>{
   assert.ok(expression.includes("'credentials'"),'Unknown credentials parser');
   return match+'\n'+indent+'final awards = '+expression.replace("'credentials'","'awards'")+';';
  });

  const section=/if \(credentials\.isNotEmpty\)\s*_section\('credentials', 'Credentials', \[/;
  assert.ok(section.test(s),'Missing credentials section');

  s=s.replace(section,`if (awards.isNotEmpty)
    _section('awards', '\${awards.length} Quality Pro \${awards.length == 1 ? "Award" : "Awards"}', [
      SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            for (final award in awards)
              Padding(
                padding: const EdgeInsets.only(right: 16),
                child: SizedBox(
                  width: 76,
                  child: Column(
                    children: [
                      SizedBox(
                        width: 64,
                        height: 64,
                        child: _text(award['image']).isEmpty
                          ? const Icon(Icons.emoji_events_outlined, size: 40)
                          : _image(award['image']),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        _text(award['name']),
                        textAlign: TextAlign.center,
                        style: const TextStyle(fontSize: 12, height: 1.3),
                      ),
                    ],
                  ),
                ),
              ),
          ],
        ),
      ),
    ]),
  if (credentials.isNotEmpty)
    _section('credentials', 'Credentials', [`);

  // Remove unused constant only when there are no other references.
  if((s.match(/\b_line\b/g)||[]).length===1){
   s=s.replace(/^\s*const _line = [^;\n]+;\n/m,'\n');
  }

  return s;
 });
}

// Write only after all required anchors have passed.

for(const [file,content] of staged){
 fs.writeFileSync(file,content,'utf8');
 console.log('Updated '+file);
}