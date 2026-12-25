const fs=require('fs');
const assert=require('assert');
const changes=new Map();

function replace(p,a,b){
  const s=changes.get(p)??fs.readFileSync(p,'utf8').replace(/\r\n/g,'\n');
  assert(s.includes(a),'Missing anchor: '+p+' '+a);
  changes.set(p,s.replace(a,b));
}

const source='qualitycopilotwebsite/lib/contractor-source.ts';

replace(source,
'message: string; businessReply: string }[];',
'message: string; businessReply: string; createdAt: string }[];');

replace(source,
'businessReply: text(item?.businessReply),',
'businessReply: text(item?.businessReply),\n        createdAt: text(item?.createdAt),');

for(const prefix of ['', 'customer_app/']){
  const p=prefix+'lib/features/home/presentation/screens/qc_profile_reviews.dart';

  replace(p,
"if (_text(review['completionDate']).isNotEmpty)",
"if (_text(review['createdAt']).isNotEmpty)");

  replace(p,
"_text(review['completionDate']),",
"_text(review['createdAt']),");
}

for(const [p,s] of changes){
  fs.writeFileSync(p,s);
  console.log('UPDATED:',p);
}