const fs=require('fs');
const assert=require('node:assert/strict');

const folder='features/home/presentation/screens/';
const customerFile='customer_app/lib/'+folder+'contractor_public_profile.dart';
const contractorFile='lib/'+folder+'contractor_public_profile.dart';

const staged=new Map();

function read(file){
 return fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n');
}

for(const file of [customerFile,contractorFile]){
 let s=read(file);

 assert.ok(
  s.includes('QcProfileReviews('),
  'QC067 must complete before integration: '+file
 );

 assert.ok(
  s.includes("import 'qc_profile_reviews.dart';"),
  'Missing review component import: '+file
 );

 // Ensure the sticky section navigation includes Reviews.
 if(!s.includes("'reviews': 'Reviews'")){
  const anchor="if (books.isNotEmpty) 'ideabooks': 'Ideabooks',";

  assert.equal(s.split(anchor).length,2);

  s=s.replace(
   anchor,
   "'reviews': 'Reviews',\n      "+anchor
  );
 }

 staged.set(file,s);
}

// Confirm both native review components match.
const rootReview='lib/'+folder+'qc_profile_reviews.dart';
const customerReview='customer_app/lib/'+folder+'qc_profile_reviews.dart';

let reviews=read(rootReview);

assert.equal(reviews,read(customerReview));

assert.ok(
 reviews.includes("field(_message,'Your experience',3000,lines:5)") ||
 /field\(\s*_message,\s*'Your experience',\s*3000/.test(reviews),
 'Review limit must match backend'
);

// Add optional completion date using the native date picker.

const ratingAnchor=' int _rating=0;';

assert.equal(reviews.split(ratingAnchor).length,2);

reviews=reviews.replace(
 ratingAnchor,
 ` DateTime? _completionDate;

 Future<void> selectCompletionDate() async {
  final now=DateTime.now();

  final selected=await showDatePicker(
   context:context,
   initialDate:_completionDate??now,
   firstDate:DateTime(1900),
   lastDate:now,
  );

  if(selected!=null && mounted){
   setState(()=>_completionDate=selected);
  }
 }

`+ratingAnchor
);

const payloadAnchor="'rating':_rating,";

assert.equal(reviews.split(payloadAnchor).length,2);

reviews=reviews.replace(
 payloadAnchor,
 payloadAnchor+`
     if(_completionDate!=null)
      'completionDate':_completionDate!.toIso8601String().substring(0,10),
`
);

const fieldAnchor="field(_message,'Your experience',3000,lines:5),";

assert.equal(reviews.split(fieldAnchor).length,2);

reviews=reviews.replace(
 fieldAnchor,
 `
         OutlinedButton.icon(
          onPressed:_sending?null:selectCompletionDate,
          icon:const Icon(Icons.calendar_today_outlined,size:18),
          label:Text(
           _completionDate==null
            ?'Completion date (optional)'
            :_completionDate!.toIso8601String().substring(0,10),
          ),
         ),
         if(_completionDate!=null)
          TextButton(
           onPressed:_sending?null:(){
            setState(()=>_completionDate=null);
           },
           child:const Text('Clear date'),
          ),
         const SizedBox(height:12),
         `+fieldAnchor
);

staged.set(rootReview,reviews);
staged.set(customerReview,reviews);

for(const [file,content] of staged){
 fs.writeFileSync(file,content,'utf8');
 console.log('Updated '+file);
}