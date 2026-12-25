const fs = require('fs');
const assert = require('assert');
const changes = new Map();

function read(p) {
  return changes.get(p) ?? fs.readFileSync(p,'utf8').replace(/\r\n/g,'\n');
}

function replace(p,a,b) {
  const s=read(p);
  assert(s.includes(a),'Missing anchor: '+p+'\n'+a);
  changes.set(p,s.replace(a,b));
}

const root='lib/features/home/presentation/screens/';
const p=root+'contractor_public_profile.dart';

replace(p,"  String? selectedId;\n",'');

replace(p,"      selectedId = id(item);\n",'');

replace(p,`    final selected = lists.firstWhere(
      (item) => id(item) == selectedId,
      orElse: () => lists.first,
    );

`,'');

replace(p,"  String id(Map item) => item['id']?.toString() ?? '';\n",'');

const source=read(p);
const start=source.indexOf('        const SizedBox(height: 14),',source.indexOf('class _ProfileCollectionTabsState'));
const end=source.indexOf('        widget.preview(selected),',start);

assert(start>=0 && end>start,'Ideas layout anchor missing');

changes.set(p,source.slice(0,start)+`        const SizedBox(height: 24),
        const Text(
          'Ideas for you',
          style: TextStyle(
            fontSize: 20,
            fontWeight: FontWeight.w600,
            color: Color(0xff222222),
          ),
        ),
        const SizedBox(height: 18),
        for (final item in lists)
          Padding(
            padding: const EdgeInsets.only(bottom: 22),
            child: widget.preview(item),
          ),
`+source.slice(end+'        widget.preview(selected),'.length));

replace(p,`            fillColor: const Color(0xfff3f3f3),`, `            fillColor: const Color(0xfff5f5f5),
            isDense: true,
            contentPadding: const EdgeInsets.symmetric(
              horizontal: 15,
              vertical: 12,
            ),`);

const website='qualitycopilotwebsite/components/contractor-collections.tsx';

changes.set(website,read(website).replace(/^[ \t]+$/gm,''));

const backend='backend/contractor-showcase.mjs';

replace(backend,
'SELECT id,reviewer_name AS reviewerName,rating,message,business_reply AS businessReply,published',
"SELECT id,reviewer_name AS reviewerName,rating,message,business_reply AS businessReply,published,DATE_FORMAT(created_at,'%Y-%m-%d') AS createdAt");

for(const [file,content] of changes){
  fs.writeFileSync(file,content);
  console.log('UPDATED:',file);
}

console.log('QC075 initial changes completed.');