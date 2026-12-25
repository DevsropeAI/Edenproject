const fs=require('fs');
const assert=require('node:assert/strict');
const staged=new Map();

function edit(file,fn){
 const source=fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n');
 staged.set(file,fn(source));
}
function replace(s,a,b){
 assert.equal(s.split(a).length,2,'Anchor mismatch: '+a);
 return s.replace(a,b);
}

// Fix whitespace reported by git diff --check.
edit('qualitycopilotwebsite/app/[slug]/page.tsx',s=>
 s.replace(/^[ \t]+$/gm,'')
);

// Align both Flutter profile business sections.
for(const file of [
 'lib/features/home/presentation/screens/contractor_public_profile.dart',
 'customer_app/lib/features/home/presentation/screens/contractor_public_profile.dart'
]){
 edit(file,s=>{
  s=replace(s,
   "if (credentials.isNotEmpty) 'credentials': 'Credentials',",
   "if (awards.isNotEmpty) 'awards': 'Awards',\n      if (credentials.isNotEmpty) 'credentials': 'Credentials',"
  );

  s=replace(s,
   "_detail('Business Name', name),",
   "if (_text(p['category']).isNotEmpty)\n  _detail('Category', p['category']),"
  );

  const followers=/_detail\(\s*'Followers',\s*'\$\{stats\['totalFollowers'\] \?\? 0\} Followers',\s*\),/;
  assert.ok(followers.test(s),'Missing followers field');
  s=s.replace(followers,'');

  const socials=/if \(_records\(p\['socialLinks'\]\)\.isNotEmpty\)\s*Wrap\([\s\S]*?child: Text\(_text\(link\['label'\]\)\),\s*\),\s*\],\s*\),/;
  assert.ok(socials.test(s),'Missing social links');
  s=s.replace(socials,'');

  s=replace(s,
   "_detail('Address', p['address']),",
   `_detail('Address', p['address']),
    if (_records(p['socialLinks']).isNotEmpty)
      Wrap(
        spacing: 12,
        runSpacing: 8,
        children: [
          for (final link in _records(p['socialLinks']))
            Tooltip(
              message: _text(link['label']),
              child: InkWell(
                onTap: () => _open(_text(link['url'])),
                borderRadius: BorderRadius.circular(20),
                child: Container(
                  width: 34,
                  height: 34,
                  alignment: Alignment.center,
                  decoration: const BoxDecoration(
                    color: Color(0xFF777777),
                    shape: BoxShape.circle,
                  ),
                  child: Text(
                    _qcSocialSymbol(_text(link['label'])),
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 14,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),`
  );

  if((s.match(/\bstats\b/g)||[]).length===2){
   s=s.replace(/^\s*final stats = p\['stats'\] is Map \? p\['stats'\] as Map : \{\};\n/m,'\n');
  }

  s+=`
String _qcSocialSymbol(String label) {
  final value = label.toLowerCase();
  if (value.contains('facebook')) return 'f';
  if (value.contains('linkedin')) return 'in';
  if (value.contains('instagram')) return '◎';
  if (value.contains('youtube')) return '▶';
  if (value.contains('twitter') || value == 'x') return 'X';
  return '↗';
}
`;
  return s;
 });
}

// Improve professional discovery website.
edit('qualitycopilotwebsite/components/mobile-pros.tsx',s=>{
 s=replace(s,
  "import { Icon } from './icons';",
  "import { Icon } from './icons';\nimport './mobile-pros-v2.css';"
 );

 s=replace(s,
  '<h1>Find a pro</h1>',
  '<h1>Find Quality Pros</h1>'
 );

 s=replace(s,
  '<h1>Professionals</h1>',
  '<h1>{filters.service ? titles.get(filters.service) ?? "Quality Pros" : "Quality Pros"}</h1>'
 );

 s=replace(s,
  '<button onClick={() => open(\'area\')}>Location</button>',
  '<button onClick={() => open(\'area\')}><Icon name="search" />{filters.area || "Location"} <span aria-hidden="true">⌄</span></button>'
 );

 s=replace(s,
  '<button onClick={() => open(\'service\')}>Pro category</button>',
  '<button onClick={() => open(\'service\')}>Pro category <span aria-hidden="true">⌄</span></button>'
 );

 s=replace(s,
  '<button onClick={() => open(\'project\')}>Project type</button>',
  '<button onClick={() => open(\'project\')}>Project type <span aria-hidden="true">⌄</span></button>'
 );

 s=replace(s,
  'const projectTypes = [...new Set',
  'const availableAreas = [...new Set((professionals ?? []).flatMap(pro => pro.areas))].sort();\n  const projectTypes = [...new Set'
 );

 s=replace(s,
  '<label>City or service area<input value={draft.area}',
  '<label>City or service area<input list="qc-pro-areas" placeholder="Enter your city" value={draft.area}'
 );

 s=replace(s,
  '<button className="btn outline" type="button" disabled={locating} onClick={useLocation}>',
  '<datalist id="qc-pro-areas">{availableAreas.map(area => <option key={area} value={area}/>)}</datalist>\n          <button className="btn outline" type="button" disabled={locating} onClick={useLocation}>'
 );

 s=replace(s,
  '<Link className="btn outline" href={profile}>View profile</Link>',
  '<div className="qc-pro-card-actions"><Link className="btn outline" href={profile}>View profile</Link><Link className="btn dark" href={`${profile}?contact=1`}>Send Message</Link></div>'
 );

 s=replace(s,
  "{typeof pro.rating === 'number' && <p>★ {pro.rating.toFixed(1)}{typeof pro.reviewCount === 'number' && ` · ${pro.reviewCount} reviews`}</p>}",
  `{typeof pro.rating === 'number' && <p className="qc-pro-rating">
    <span aria-hidden="true">★</span> {pro.rating.toFixed(1)}
    {typeof pro.reviewCount === 'number' && <span className="qc-pro-review-count"> ({pro.reviewCount} {pro.reviewCount === 1 ? 'review' : 'reviews'})</span>}
  </p>}`
 );

 return s;
});

for(const [file,content] of staged){
 fs.writeFileSync(file,content,'utf8');
 console.log('Updated '+file);
}