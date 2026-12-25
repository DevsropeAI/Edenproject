const fs=require('fs');
const assert=require('node:assert/strict');
const staged=new Map();
const folder='features/home/presentation/screens/';

function edit(file,fn){
 const s=fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n');
 staged.set(file,fn(s));
}

function replace(s,a,b){
 assert.equal(s.split(a).length,2,'Anchor mismatch: '+a);
 return s.replace(a,()=>b);
}

// Expose only the existing public business description.
// Do not expose private registration or account information.

edit('backend/contractor-showcase.mjs',s=>{
 s=replace(s,
  'SELECT p.slug,s.business_name AS name,s.business_category AS category,',
  'SELECT p.slug,s.business_name AS name,s.business_category AS category,s.about AS description,'
 );

 s=replace(s,
  'profiles.map(({slug,name,category,hasLogo,cover,rating,reviewCount})=>[',
  'profiles.map(({slug,name,category,description,hasLogo,cover,rating,reviewCount})=>['
 );

 s=replace(s,
  'slug,{slug,name,category,hasLogo:Boolean(hasLogo),serviceIds:[],areas:[],',
  "slug,{slug,name,category,...(description?{description:String(description).slice(0,500)}:{}),hasLogo:Boolean(hasLogo),serviceIds:[],areas:[],"
 );

 return s;
});

// Website directory data contract.

edit('qualitycopilotwebsite/lib/discovery.ts',s=>{
 const start=s.indexOf('export type Professional');
 const end=s.indexOf('};',start);
 assert.ok(start>=0 && end>start);

 const type=s.slice(start,end);
 assert.ok(!type.includes('description?:'));

 return s.slice(0,end)+'  description?: string;\n'+s.slice(end);
});

// Native profile messaging.
// Resolve the company identity from the existing header widget.

edit('lib/'+folder+'contractor_public_profile.dart',s=>{
 const start=s.indexOf('class QcProfileHeader');
 assert.ok(start>=0);

 const header=s.slice(start);
 const button='onPressed: () => widget.open(profileUrl),';

 assert.equal(header.split(button).length,2);

 // Existing profileUrl is the canonical public profile link.
 // Extract its slug without hardcoding a company.

 const updated=replace(header,button,`
onPressed: () {
  final uri = Uri.tryParse(profileUrl);
  final segments = uri?.pathSegments.where((part) => part.isNotEmpty).toList() ?? [];
  if (segments.isEmpty) return;
  qcSendMessage(
    context,
    segments.last,
  );
},
`);

 return s.slice(0,start)+updated;
});

// Improve the reusable native professional directory cards.

for(const root of ['lib/','customer_app/lib/']){
 edit(root+folder+'qc_directory_card.dart',s=>{
  s=replace(s,
   "final category = _qcText(pro['category']);",
   "final category = _qcText(pro['category']);\n    final description = _qcText(pro['description']).trim();"
  );

  s=replace(s,
   'width: 54,\n                    height: 54,',
   'width: 48,\n                    height: 48,'
  );

  s=replace(s,
   '                if (areas.isNotEmpty) ...[',
   `                if (description.isNotEmpty) ...[
                  const SizedBox(height: 12),
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Icon(
                        Icons.work_outline,
                        size: 18,
                        color: Color(0xFF666666),
                      ),
                      const SizedBox(width: 6),
                      Expanded(
                        child: Text(
                          description,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 14, height: 1.5),
                        ),
                      ),
                    ],
                  ),
                ],
                if (areas.isNotEmpty) ...[`
  );

  return s;
 });
}

// Customer directory currently has its own existing card.
// Preserve its native navigation and message handlers.

edit('customer_app/lib/'+folder+'customer_pros.dart',s=>{
 const start=s.indexOf('class _ProCard extends StatefulWidget');
 assert.ok(start>=0);

 let card=s.slice(start);

 const anchor="final category = _text(pro['category']);";
 assert.equal(card.split(anchor).length,2);

 card=replace(card,anchor,
  anchor+"\n    final description = _text(pro['description']).trim();"
 );

 card=replace(card,
  '                if (areas.isNotEmpty) ...[',
  `                if (description.isNotEmpty) ...[
                  const SizedBox(height: 12),
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Icon(Icons.work_outline,
                        size: 18, color: Color(0xFF666666)),
                      const SizedBox(width: 6),
                      Expanded(
                        child: Text(
                          description,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 14, height: 1.5),
                        ),
                      ),
                    ],
                  ),
                ],
                if (areas.isNotEmpty) ...[`
 );

 return s.slice(0,start)+card;
});

// Write only after every assertion has passed.

for(const [file,content] of staged){
 fs.writeFileSync(file,content,'utf8');
 console.log('Updated '+file);
}