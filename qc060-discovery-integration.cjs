const fs=require('fs');
const assert=require('node:assert/strict');
const staged=new Map();

function edit(file,fn){
 const s=fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n');
 staged.set(file,fn(s));
}
function replace(s,a,b){
 assert.equal(s.split(a).length,2,'Anchor mismatch: '+a);
 return s.replace(a,b);
}

// Website profile: use real service catalogue and public service areas.
edit('qualitycopilotwebsite/app/[slug]/page.tsx',s=>{
 s=replace(s,
  "import { ProfileEngagement } from '@/components/profile-engagement';",
  "import { ProfileEngagement } from '@/components/profile-engagement';\nimport { FindQualityPros } from '@/components/find-quality-pros';\nimport { getDirectory } from '@/lib/discovery';"
 );

 const anchor='      {true && <section id="reviews"';
 assert.ok(s.includes(anchor));

 s=replace(s,anchor,
  `      <FindQualityPros
        areas={discoveryAreas}
        services={discoveryServices}
      />

`+anchor
 );

 const redirect="await redirectContractorSlug(slug, c.slug, '', searchParams);";
 s=replace(s,redirect,redirect+`
  const [discoveryDirectory, discoveryCatalogue, profileQuery] = await Promise.all([
    getDirectory(),
    getServices(),
    searchParams,
  ]);
  const discoveryAreas = [...c.areas, ...(discoveryDirectory?.professionals ?? []).flatMap(pro => pro.areas)];
  const discoveryServices = discoveryCatalogue ?? [];
  const openContact = profileQuery.contact === '1';
`);

 s=replace(s,
  '<div className="cp-actions">\n        <ProfileEngagement slug={c.slug} businessName={c.businessName} kind="messages"/>',
  '<div className="cp-actions">\n        <ProfileEngagement slug={c.slug} businessName={c.businessName} kind="messages" autoOpen={openContact}/>'
 );
 return s;
});

// Open only the main contact dialog, never both desktop and mobile dialogs.
edit('qualitycopilotwebsite/components/profile-engagement.tsx',s=>{
 s=replace(s,
  "import {useRef,useState,type FormEvent} from 'react';",
  "import {useEffect,useRef,useState,type FormEvent} from 'react';"
 );
 s=replace(s,
  '  className?:string;',
  '  className?:string;\n  autoOpen?:boolean;'
 );
 s=replace(s,
  '({slug,businessName,kind,className}:Props)',
  '({slug,businessName,kind,className,autoOpen=false}:Props)'
 );
 s=replace(s,
  "  const review=kind==='reviews';",
  `  const review=kind==='reviews';

  useEffect(()=>{
    if(!autoOpen || review)return;
    const element=dialog.current;
    if(element && !element.open)element.showModal();
  },[autoOpen,review]);`
 );
 return s;
});

// Native customer results: accept location from profile discovery.
edit('customer_app/lib/features/home/presentation/screens/customer_pros.dart',s=>{
 s=replace(s,
  'const ProsResultsScreen({super.key, required this.initialService});',
  "const ProsResultsScreen({super.key, required this.initialService, this.initialArea = ''});"
 );
 s=replace(s,
  'final String initialService;',
  'final String initialService;\n  final String initialArea;'
 );
 s=replace(s,
  "String _location = '', _project = '', _query = '', _sort = 'name';",
  "late String _location = widget.initialArea;\n  String _project = '', _query = '', _sort = 'name';"
 );
 s=replace(s,
  'widget.initialService.isEmpty ||',
  'widget.initialArea.isNotEmpty ||\n          widget.initialService.isEmpty ||'
 );
 return s;
});

edit('customer_app/lib/core/router/app_router.dart',s=>{
 return replace(s,
  "initialService: state.uri.queryParameters['service'] ?? '',",
  "initialService: state.uri.queryParameters['service'] ?? '',\n          initialArea: state.uri.queryParameters['area'] ?? '',"
 );
});

for(const [file,content] of staged){
 fs.writeFileSync(file,content,'utf8');
 console.log('Updated '+file);
}