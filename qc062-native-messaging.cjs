const fs=require('fs');
const assert=require('node:assert/strict');

const folder='features/home/presentation/screens/';
const customer='customer_app/lib/'+folder;
const contractor='lib/'+folder;
const staged=new Map();

const read=file=>fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n');

function replace(s,a,b){
 if(s.split(a).length===2)return s.replace(a,b);

 const escaped=a.trim().split(/\s+/)
   .map(part=>part.replace(/[.*+?^$\{\}()|[\]\\]/g,'\\$&'))
   .join('\\s*');

 const pattern=new RegExp(escaped,'g');
 const matches=[...s.matchAll(pattern)];
 assert.equal(matches.length,1,'Missing or duplicate anchor: '+a);

 return s.replace(pattern,()=>b);
}

// Reuse the already implemented native message dialog.
let profile=read(customer+'contractor_public_profile.dart');
const start=profile.indexOf('class _QcMessageDialog extends');
const end=profile.indexOf('class QcProfileHeader',start);
assert.ok(start>=0 && end>start,'Message dialog boundaries not found');

const dialog=profile.slice(start,end).trim();
assert.ok(dialog.includes('/messages'));
assert.ok(dialog.includes('apiClientProvider'));

const sharedDialog=`
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/network/api_client.dart';

${dialog.replaceAll('_QcMessageDialog','QcMessageDialog')}

Future<void> qcSendMessage(BuildContext context,String slug) async {
 if(slug.isEmpty)return;
 final sent=await showDialog<bool>(
   context:context,
   barrierDismissible:false,
   builder:(_)=>QcMessageDialog(slug:slug),
 );
 if(sent==true && context.mounted){
   ScaffoldMessenger.of(context).showSnackBar(
     const SnackBar(content:Text('Your message has been sent.')),
   );
 }
}
`;

staged.set(customer+'qc_message_dialog.dart',sharedDialog);
staged.set(contractor+'qc_message_dialog.dart',sharedDialog);

// Replace the contractor results website messaging fallback.
let results=read(contractor+'qc_pros_results.dart');
results="import 'qc_message_dialog.dart';\n"+results;

// Extract the existing customer carousel card for consistent styling.
let pros=read(customer+'customer_pros.dart');
const cardStart=pros.indexOf('class _ProCard extends StatefulWidget');
assert.ok(cardStart>=0);
let card=pros.slice(cardStart);
assert.ok(card.trimEnd().endsWith('}'));

card=card.replaceAll('_ProCard','QcDirectoryCard');
card=card.replaceAll('_Record','Map');
card=card.replaceAll('_text(','_qcText(');
card=card.replaceAll('_values(','_qcValues(');

card=replace(
 card,
 'const QcDirectoryCard({super.key, required this.pro, required this.projects});',
 `const QcDirectoryCard({
   super.key,
   required this.pro,
   required this.projects,
   required this.onOpen,
 });

 final VoidCallback onOpen;`
);

card=replace(
 card,
 "void open() => context.push('/pros/profile/$slug');",
 'void open() => widget.onOpen();'
);

card=replace(
 card,
 `child: HomePicture(
                          url:
                              '$profile/media/\${Uri.encodeComponent(images[index])}',
                          label: name,
                        ),`,
 `child: Image.network(
                          '$profile/media/\${Uri.encodeComponent(images[index])}',
                          width:double.infinity,
                          fit:BoxFit.cover,
                          errorBuilder:(_,_,_)=>const ColoredBox(
                            color:Color(0xFFECECEC),
                            child:Center(child:Icon(Icons.image_outlined)),
                          ),
                        ),`
);

const buttonStart=card.indexOf('                OutlinedButton(');
assert.ok(buttonStart>=0);
const buttonEnd=card.indexOf("child: const Text('View profile'),",buttonStart);
assert.ok(buttonEnd>buttonStart);
const closing=card.indexOf('                ),',buttonEnd);
assert.ok(closing>buttonEnd);

card=card.slice(0,buttonStart)+`
                FilledButton.icon(
                  onPressed:()=>qcSendMessage(context,_qcText(pro['slug'])),
                  style:FilledButton.styleFrom(
                    backgroundColor:Colors.black,
                    foregroundColor:Colors.white,
                    minimumSize:const Size.fromHeight(42),
                    shape:RoundedRectangleBorder(
                      borderRadius:BorderRadius.circular(3),
                    ),
                  ),
                  icon:const Icon(Icons.mail_outline,size:19),
                  label:const Text('Send Message',style:TextStyle(fontSize:15)),
                ),`+card.slice(closing+'                ),'.length);

const cardFile=`
import 'package:flutter/material.dart';
import '../../../../core/config/app_config.dart';
import 'qc_message_dialog.dart';

String _qcText(dynamic value)=>value?.toString()??'';
List<String> _qcValues(dynamic value)=>
 value is List?value.whereType<String>().toList():[];

${card}
`;

staged.set(customer+'qc_directory_card.dart',cardFile);
staged.set(contractor+'qc_directory_card.dart',cardFile);

// Add native messaging to the existing customer search card.
pros="import 'qc_message_dialog.dart';\n"+pros;
const oldButton=`                OutlinedButton(
                  onPressed: open,
                  style: OutlinedButton.styleFrom(
                    foregroundColor: const Color(0xFF222222),
                    minimumSize: const Size.fromHeight(40),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(3),
                    ),
                  ),
                  child: const Text('View profile'),
                ),`;

pros=replace(pros,oldButton,`
                FilledButton.icon(
                  onPressed:()=>qcSendMessage(context,_text(pro['slug'])),
                  style:FilledButton.styleFrom(
                    backgroundColor:Colors.black,
                    foregroundColor:Colors.white,
                    minimumSize:const Size.fromHeight(42),
                    shape:RoundedRectangleBorder(
                      borderRadius:BorderRadius.circular(3),
                    ),
                  ),
                  icon:const Icon(Icons.mail_outline,size:19),
                  label:const Text('Send Message',style:TextStyle(fontSize:15)),
                ),`);

staged.set(customer+'customer_pros.dart',pros);

// Make directory projects available to contractor results.
const discoveryFile=contractor+'qc_find_pros.dart';
let discovery=read(discoveryFile);
assert.ok(!discovery.includes("'projects': directory"));
const match=discovery.match(/(['"]professionals['"]:\s*directory is Map[\s\S]*?,\s*\[\],)/);
if(match){
 discovery=discovery.replace(match[0],match[0]+
 "\n    'projects': directory is Map ? directory['projects'] : [],");
}else{
 const anchor="'services':";
 assert.equal(discovery.split(anchor).length,2);
 discovery=discovery.replace(anchor,
 "'projects': directory is Map ? directory['projects'] : [],\n    "+anchor);
}
staged.set(discoveryFile,discovery);

// Replace contractor result cards with the shared carousel layout.
results="import 'qc_directory_card.dart';\n"+results;
const loop=results.indexOf('for (final pro in pros)');
assert.ok(loop>=0);

const container=results.indexOf('Container(',loop);
assert.ok(container>loop);

// Find matching closing parenthesis while respecting quoted strings.
let depth=0,quote=null,escaped=false,finish=-1;
for(let i=container+'Container'.length;i<results.length;i++){
 const ch=results[i];
 if(quote){
   if(escaped){escaped=false;continue;}
   if(ch==='\\'){escaped=true;continue;}
   if(ch===quote)quote=null;
   continue;
 }
 if(ch==="'"||ch==='"'){quote=ch;continue;}
 if(ch==='(')depth++;
 if(ch===')'){
   depth--;
   if(depth===0){finish=i+1;break;}
 }
}
assert.ok(finish>container,'Could not isolate contractor card');

results=results.slice(0,container)+`
QcDirectoryCard(
 key:ValueKey(pro['slug']),
 pro:pro,
 projects:qcRecords(value['projects'])
   .where((project)=>project['slug']==pro['slug']).toList(),
 onOpen:()=>openProfile(context,pro),
)`+results.slice(finish);

results=results.replace("import 'qc_message_dialog.dart';\n",'');
staged.set(contractor+'qc_pros_results.dart',results);

// Write only after all assertions pass.
for(const [file,content] of staged){
 fs.writeFileSync(file,content,'utf8');
 console.log('Updated '+file);
}