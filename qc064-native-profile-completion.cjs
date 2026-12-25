const fs=require('fs');
const assert=require('node:assert/strict');

const folder='features/home/presentation/screens/';
const roots=['lib/','customer_app/lib/'];
const staged=new Map();

const read=file=>fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n');

function replace(s,a,b){
 assert.equal(s.split(a).length,2,'Anchor mismatch: '+a);
 return s.replace(a,()=>b);
}

for(const root of roots){
 const path=root+folder;
 const file=path+'qc_message_dialog.dart';
 let s=read(file);

 s=replace(s,
  'const QcMessageDialog({required this.slug, required this.businessName});',
  'const QcMessageDialog({super.key, required this.slug, required this.businessName});'
 );

 const signature=/Future<void> qcSendMessage\(\s*BuildContext context,\s*String slug,?\s*\)/;
 assert.ok(signature.test(s));

 s=s.replace(signature,
  "Future<void> qcSendMessage(BuildContext context, String slug, {String businessName = 'Professional'})"
 );

 s=replace(s,
  'QcMessageDialog(slug: slug)',
  'QcMessageDialog(slug: slug, businessName: businessName)'
 );

 staged.set(file,s);

 const cardFile=path+'qc_directory_card.dart';
 let card=read(cardFile);

 const call=/qcSendMessage\(\s*context,\s*_qcText\(pro\['slug'\]\),?\s*\)/g;
 assert.equal([...card.matchAll(call)].length,1);

 card=card.replace(call,
  "qcSendMessage(context, _qcText(pro['slug']), businessName: _qcText(pro['name']))"
 );

 staged.set(cardFile,card);
}

const customerPros='customer_app/lib/'+folder+'customer_pros.dart';
let customer=read(customerPros);

const customerCall=/qcSendMessage\(\s*context,\s*_text\(pro\['slug'\]\),?\s*\)/g;
assert.equal([...customer.matchAll(customerCall)].length,1);

customer=customer.replace(customerCall,
 "qcSendMessage(context, _text(pro['slug']), businessName: _text(pro['name']))"
);

staged.set(customerPros,customer);

// Add a native public profile screen without modifying
// the existing authenticated contractor profile provider.

const profileFile='lib/'+folder+'contractor_public_profile.dart';
let profile=read(profileFile);

assert.ok(!profile.includes('class QcPublishedProfileScreen'));

profile="import 'qc_message_dialog.dart';\n"+profile;

profile=replace(profile,
 'const _ProfilePage({required this.profile});',
 `const _ProfilePage({
   required this.profile,
   this.isOwner = true,
 });
 final bool isOwner;`
);

const screen=`
final qcPublishedProfileProvider =
 FutureProvider.autoDispose.family<Map<String,dynamic>?,String>((ref,slug) async {
   final api=ref.watch(apiClientProvider);
   final response=await api.get(
     '/public-contractors/\${Uri.encodeComponent(slug)}',
   );

   final raw=response.data;
   if(raw is! Map)return null;

   final value=raw['profile'] is Map ? raw['profile'] : raw;
   if(value is! Map || value['slug']==null)return null;

   final result=Map<String,dynamic>.from(value);

   try{
     final materials=await api.get(
       '/materials?supplier=\${Uri.encodeComponent(slug)}',
     );
     if(materials.data is Map){
       result['materials']=materials.data['materials'];
     }
   }catch(_){
     result['materialsUnavailable']=true;
   }

   return result;
 });

class QcPublishedProfileScreen extends ConsumerWidget {
 const QcPublishedProfileScreen({super.key,required this.slug});
 final String slug;

 @override
 Widget build(BuildContext context,WidgetRef ref){
   final data=ref.watch(qcPublishedProfileProvider(slug));
   return Scaffold(
     backgroundColor:Colors.white,
     appBar:AppBar(
       backgroundColor:Colors.white,
       foregroundColor:Colors.black,
       title:const Text('Professional profile',
         style:TextStyle(fontSize:18)),
     ),
     body:data.when(
       loading:()=>const Center(child:CircularProgressIndicator()),
       error:(_,_)=>Center(
         child:TextButton(
           onPressed:()=>ref.invalidate(qcPublishedProfileProvider(slug)),
           child:const Text('Retry loading profile'),
         ),
       ),
       data:(profile)=>profile==null
         ?const Center(child:Text('This profile is unavailable.'))
         :_ProfilePage(profile:profile,isOwner:false),
     ),
   );
 }
}

`;

profile=replace(profile,
 'const _ink = Color(0xFF16171F);',
 screen+'const _ink = Color(0xFF16171F);'
);

profile=replace(profile,
 'customer: false,',
 'customer: !widget.isOwner,'
);

staged.set(profileFile,profile);

// Replace external website navigation with native profile navigation.

const resultsFile='lib/'+folder+'qc_pros_results.dart';
let results=read(resultsFile);

results=replace(results,
 "import 'package:url_launcher/url_launcher.dart';",
 "import 'contractor_public_profile.dart';"
);

const start=results.indexOf('  Future<void> openProfile(');
const end=results.indexOf('  @override',start);

assert.ok(start>=0 && end>start);

results=results.slice(0,start)+`
  void openProfile(BuildContext context,Map pro){
    final slug=pro['slug']?.toString()??'';
    if(slug.isEmpty)return;

    Navigator.of(context).push(
      MaterialPageRoute(
        builder:(_)=>QcPublishedProfileScreen(slug:slug),
      ),
    );
  }

`+results.slice(end);

staged.set(resultsFile,results);

// Apply staged changes only after all assertions pass.

for(const [file,content] of staged){
 fs.writeFileSync(file,content,'utf8');
 console.log('Updated '+file);
}