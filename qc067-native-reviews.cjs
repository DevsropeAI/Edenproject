const fs=require('fs');
const assert=require('node:assert/strict');
const staged=new Map();
const folder='features/home/presentation/screens/';

function read(file){
 return fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n');
}

function replace(s,a,b){
 assert.equal(s.split(a).length,2,'Anchor mismatch: '+a);
 return s.replace(a,()=>b);
}

const reviewSource="\nimport 'package:flutter/material.dart';\nimport 'package:flutter_riverpod/flutter_riverpod.dart';\n\nimport '../../../../core/network/api_client.dart';\n\nString _text(dynamic value)=>value?.toString().trim()??'';\n\nclass QcProfileReviews extends StatelessWidget {\n const QcProfileReviews({\n  super.key,\n  required this.slug,\n  required this.businessName,\n  required this.reviews,\n  required this.isOwner,\n });\n\n final String slug;\n final String businessName;\n final List<Map> reviews;\n final bool isOwner;\n\n Widget stars(num rating){\n  return Row(\n   mainAxisSize:MainAxisSize.min,\n   children:List.generate(5,(index)=>Icon(\n    index<rating?Icons.star:Icons.star_border,\n    size:16,\n    color:const Color(0xFFB38B39),\n   )),\n  );\n }\n\n Future<void> writeReview(BuildContext context) async {\n  final submitted=await showDialog<bool>(\n   context:context,\n   barrierDismissible:false,\n   builder:(_)=>_ReviewDialog(\n    slug:slug,\n    businessName:businessName,\n   ),\n  );\n\n  if(submitted==true && context.mounted){\n   ScaffoldMessenger.of(context).showSnackBar(\n    const SnackBar(\n     content:Text('Your review has been submitted for approval.'),\n    ),\n   );\n  }\n }\n\n @override\n Widget build(BuildContext context){\n  return Column(\n   crossAxisAlignment:CrossAxisAlignment.start,\n   children:[\n    if(!isOwner && slug.isNotEmpty)\n     SizedBox(\n      width:double.infinity,\n      height:42,\n      child:OutlinedButton(\n       style:OutlinedButton.styleFrom(\n        foregroundColor:Colors.black,\n        side:const BorderSide(color:Colors.black),\n        shape:RoundedRectangleBorder(\n         borderRadius:BorderRadius.circular(3),\n        ),\n       ),\n       onPressed:()=>writeReview(context),\n       child:const Text('Write a Review',\n        style:TextStyle(fontSize:15,fontWeight:FontWeight.w500)),\n      ),\n     ),\n    if(reviews.isEmpty)\n     const Padding(\n      padding:EdgeInsets.symmetric(vertical:16),\n      child:Text('No published reviews yet.',\n       style:TextStyle(fontSize:14,color:Colors.black54)),\n     ),\n    for(final review in reviews)\n     Container(\n      width:double.infinity,\n      padding:const EdgeInsets.symmetric(vertical:18),\n      decoration:const BoxDecoration(\n       border:Border(bottom:BorderSide(color:Color(0xFFE5E5E5))),\n      ),\n      child:Column(\n       crossAxisAlignment:CrossAxisAlignment.start,\n       children:[\n        Row(\n         crossAxisAlignment:CrossAxisAlignment.center,\n         children:[\n          CircleAvatar(\n           radius:21,\n           backgroundColor:const Color(0xFFECEFED),\n           foregroundColor:Colors.black54,\n           child:Text(\n            _text(review['reviewerName']).isEmpty\n             ?'?'\n             :_text(review['reviewerName']).substring(0,1).toUpperCase(),\n           ),\n          ),\n          const SizedBox(width:10),\n          Expanded(\n           child:Text(\n            _text(review['reviewerName']).isEmpty\n             ?'Customer'\n             :_text(review['reviewerName']),\n            style:const TextStyle(\n             fontSize:15,fontWeight:FontWeight.w600),\n           ),\n          ),\n          if(review['rating'] is num)\n           stars(review['rating'] as num),\n         ],\n        ),\n        if(_text(review['completionDate']).isNotEmpty)\n         Padding(\n          padding:const EdgeInsets.only(top:10),\n          child:Text(\n           _text(review['completionDate']),\n           style:const TextStyle(\n            fontSize:12,color:Colors.black54),\n          ),\n         ),\n        const SizedBox(height:12),\n        Text(\n         _text(review['message']),\n         style:const TextStyle(fontSize:15,height:1.5),\n        ),\n        if(_text(review['businessReply']).isNotEmpty)\n         Container(\n          width:double.infinity,\n          margin:const EdgeInsets.only(top:12),\n          padding:const EdgeInsets.all(12),\n          color:const Color(0xFFF5F5F5),\n          child:Column(\n           crossAxisAlignment:CrossAxisAlignment.start,\n           children:[\n            Text('Response from $businessName',\n             style:const TextStyle(fontWeight:FontWeight.w600)),\n            const SizedBox(height:6),\n            Text(_text(review['businessReply']),\n             style:const TextStyle(fontSize:14,height:1.5)),\n           ],\n          ),\n         ),\n       ],\n      ),\n     ),\n   ],\n  );\n }\n}\n\nclass _ReviewDialog extends ConsumerStatefulWidget {\n const _ReviewDialog({\n  required this.slug,\n  required this.businessName,\n });\n\n final String slug;\n final String businessName;\n\n @override\n ConsumerState<_ReviewDialog> createState()=>_ReviewDialogState();\n}\n\nclass _ReviewDialogState extends ConsumerState<_ReviewDialog>{\n final _form=GlobalKey<FormState>();\n final _name=TextEditingController();\n final _email=TextEditingController();\n final _message=TextEditingController();\n\n int _rating=0;\n bool _sending=false;\n String? _error;\n\n Future<void> submit() async {\n  if(_sending)return;\n  if(!_form.currentState!.validate())return;\n\n  if(_rating<1){\n   setState(()=>_error='Please select a star rating.');\n   return;\n  }\n\n  setState((){\n   _sending=true;\n   _error=null;\n  });\n\n  try{\n   final response=await ref.read(apiClientProvider).post(\n    '/public-contractors/${Uri.encodeComponent(widget.slug)}/reviews',\n    data:{\n     'name':_name.text.trim(),\n     'email':_email.text.trim(),\n     'rating':_rating,\n     'message':_message.text.trim(),\n    },\n   );\n\n   if(response.data is! Map || response.data['success']!=true){\n    throw StateError('Review submission not confirmed');\n   }\n\n   if(mounted)Navigator.of(context).pop(true);\n  }catch(_){\n   if(mounted){\n    setState((){\n     _sending=false;\n     _error='Unable to submit your review. Please try again.';\n    });\n   }\n  }\n }\n\n Widget field(\n  TextEditingController controller,\n  String label,\n  int limit,{\n   int lines=1,\n   TextInputType? keyboard,\n  }\n ){\n  return Padding(\n   padding:const EdgeInsets.only(bottom:14),\n   child:TextFormField(\n    controller:controller,\n    enabled:!_sending,\n    maxLength:limit,\n    maxLines:lines,\n    keyboardType:keyboard,\n    decoration:InputDecoration(\n     labelText:label,\n     border:const OutlineInputBorder(),\n     counterText:'',\n    ),\n    validator:(value){\n     final text=value?.trim()??'';\n     if(text.isEmpty)return 'Required';\n     if(label=='Email' &&\n       (!text.contains('@')||!text.contains('.'))){\n      return 'Enter a valid email';\n     }\n     return null;\n    },\n   ),\n  );\n }\n\n @override\n void dispose(){\n  _name.dispose();\n  _email.dispose();\n  _message.dispose();\n  super.dispose();\n }\n\n @override\n Widget build(BuildContext context){\n  return PopScope(\n   canPop:!_sending,\n   child:AlertDialog(\n    backgroundColor:Colors.white,\n    title:Text('Review ${widget.businessName}',\n     style:const TextStyle(fontSize:19)),\n    content:SizedBox(\n     width:440,\n     child:SingleChildScrollView(\n      child:Form(\n       key:_form,\n       child:Column(\n        crossAxisAlignment:CrossAxisAlignment.start,\n        mainAxisSize:MainAxisSize.min,\n        children:[\n         const Text('Your rating'),\n         Wrap(\n          children:List.generate(5,(index)=>IconButton(\n           tooltip:'${index+1} stars',\n           onPressed:_sending?null:(){\n            setState((){\n             _rating=index+1;\n             _error=null;\n            });\n           },\n           icon:Icon(\n            index<_rating?Icons.star:Icons.star_border,\n            color:const Color(0xFFB38B39),\n            size:28,\n           ),\n          )),\n         ),\n         const SizedBox(height:12),\n         field(_name,'Name',120),\n         field(_email,'Email',254,\n          keyboard:TextInputType.emailAddress),\n         field(_message,'Your experience',3000,lines:5),\n         const Text(\n          'Your review will be visible after approval.',\n          style:TextStyle(fontSize:12,color:Colors.black54),\n         ),\n         if(_error!=null)\n          Padding(\n           padding:const EdgeInsets.only(top:10),\n           child:Text(_error!,\n            style:const TextStyle(color:Colors.red)),\n          ),\n        ],\n       ),\n      ),\n     ),\n    ),\n    actions:[\n     TextButton(\n      onPressed:_sending?null:()=>Navigator.of(context).pop(),\n      child:const Text('Cancel'),\n     ),\n     FilledButton(\n      style:FilledButton.styleFrom(\n       backgroundColor:Colors.black,\n       foregroundColor:Colors.white,\n      ),\n      onPressed:_sending?null:submit,\n      child:Text(_sending?'Submitting...':'Submit Review'),\n     ),\n    ],\n   ),\n  );\n }\n}";

for(const root of ['lib/','customer_app/lib/']){
 const file=root+folder+'qc_profile_reviews.dart';
 assert.ok(!fs.existsSync(file));
 staged.set(file,reviewSource.trimStart());
}

// Contractor profile: replace existing review presentation.

const contractorFile='lib/'+folder+'contractor_public_profile.dart';
let contractor=read(contractorFile);

assert.ok(!contractor.includes("import 'qc_profile_reviews.dart';"));

contractor="import 'qc_profile_reviews.dart';\n"+contractor;

const reviewStart=contractor.indexOf(
 "_section('reviews', '\${reviews.length} Reviews', ["
);

assert.ok(reviewStart>=0);

const reviewEnd=contractor.indexOf(
 'if (books.isNotEmpty)',reviewStart
);

assert.ok(reviewEnd>reviewStart);

contractor=contractor.slice(0,reviewStart)+`
_section('reviews', '\${reviews.length} Reviews for $name', [
 QcProfileReviews(
  slug:_text(p['slug']),
  businessName:name,
  reviews:reviews.cast<Map>(),
  isOwner:widget.isOwner,
 ),
]),
                      `+contractor.slice(reviewEnd);

staged.set(contractorFile,contractor);

// Customer profile: add missing review section below discovery.

const customerFile='customer_app/lib/'+folder+'contractor_public_profile.dart';
let customer=read(customerFile);

assert.ok(!customer.includes("import 'qc_profile_reviews.dart';"));

customer="import 'qc_profile_reviews.dart';\n"+customer;

const discovery=customer.indexOf('QcFindPros(');
assert.ok(discovery>=0);

const books=customer.indexOf('if (books.isNotEmpty)',discovery);
assert.ok(books>discovery);

customer=customer.slice(0,books)+`
_section(
 'reviews',
 '\${(p['reviews'] is List ? p['reviews'] as List : []).length} Reviews for $name',
 [
  QcProfileReviews(
   slug:_text(p['slug']),
   businessName:name,
   reviews:p['reviews'] is List
    ?(p['reviews'] as List).whereType<Map>().toList()
    :<Map>[],
   isOwner:widget.isOwner,
  ),
 ],
),
                      `+customer.slice(books);

staged.set(customerFile,customer);

// Correct remaining customer directory logo.

const prosFile='customer_app/lib/'+folder+'customer_pros.dart';
let pros=read(prosFile);

pros=replace(
 pros,
 "'$profile/logo',",
 "'"+'${'+"const String.fromEnvironment('EDEN_WEBSITE_URL', defaultValue: 'https://qualitycopilot.ca')}"+"/$slug/logo',"
);

staged.set(prosFile,pros);

// Remove the whitespace introduced in QC066.

const webFile='qualitycopilotwebsite/components/mobile-pros.tsx';
const web=read(webFile).replace(/^[ \t]+$/gm,'');
staged.set(webFile,web);

// All assertions passed; apply staged changes.

for(const [file,content] of staged){
 fs.writeFileSync(file,content,'utf8');
 console.log('Updated '+file);
}