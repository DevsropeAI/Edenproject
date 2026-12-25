const fs=require('fs');

const contractor='lib/features/home/presentation/screens/contractor_public_profile.dart';
const customer='customer_app/lib/features/home/presentation/screens/contractor_public_profile.dart';

const plans=[];

for(const file of [contractor,customer]){
  let s=fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n');

  const state=s.indexOf('class _ProfilePageState extends State<_ProfilePage>');
  if(state<0)throw Error('Profile state not found: '+file);

  const start=s.indexOf('  Widget build(BuildContext context) {',state);
  if(start<0)throw Error('Profile build not found: '+file);

  const marker='  Widget build(BuildContext context) {';
  const position=start+marker.length;

  if(file===contractor){
    const end=s.indexOf('class QcProfileHeader',start);
    const scope=s.slice(start,end<0?s.length:end);

    if(!/\bfinal\s+averageRating\s*=/.test(scope)){
      s=s.slice(0,position)+`
    final qcRatings = _records(p['reviews'])
        .map((review) => review['rating'])
        .whereType<num>()
        .where((rating) => rating >= 1 && rating <= 5)
        .toList();
    final averageRating = qcRatings.isEmpty
        ? 0.0
        : qcRatings.reduce((a, b) => a + b) / qcRatings.length;
`+s.slice(position);
    }
  }else{
    const end=s.indexOf('class QcProfileHeader',start);
    const scope=s.slice(start,end<0?s.length:end);

    if(!/\bfinal\s+stats\s*=/.test(scope)){
      s=s.slice(0,position)+`
    final stats = p['stats'] is Map ? p['stats'] as Map : {};
`+s.slice(position);
    }
  }

  plans.push([file,s]);
}

for(const [file,s] of plans){
  fs.writeFileSync(file,s);
  console.log('Verified and repaired '+file);
}