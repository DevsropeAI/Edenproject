const fs = require('fs');
const assert = require('assert');
const staged = new Map();

const read = p => fs.readFileSync(p,'utf8').replace(/\r\n/g,'\n');

function replace(source,from,to){
  assert(source.includes(from),'Missing anchor: '+from);
  return source.replace(from,to);
}

// PART 1: Admin-selected featured Ideas photos.
// Preserve configured order and fill remaining slots
// using the existing project photo distribution.

const nativePaths = [
  'lib/features/home/presentation/screens/qc_ideas_collections.dart',
  'customer_app/lib/features/home/presentation/screens/qc_ideas_collections.dart'
];

for(const path of nativePaths){
  let s = read(path);

  const start = s.indexOf(
    '  List<String> previewPhotos(Map category)'
  );

  const end = s.indexOf(
    '  @override\n  void dispose()',
    start
  );

  assert(start >= 0 && end > start);

  const method = String.raw`  List<String> previewPhotos(Map category) {
    final projects = projectsFor(category);

    final byKey = <String, String>{};

    for (final project in projects) {
      final projectId = text(project['id']);

      for (final photo in imagesFor(project)) {
        byKey[projectId + ':media:' + photo] = photo;
      }
    }

    final selected = <String>{};
    final featured = category['featuredKeys'];

    if (featured is List) {
      for (final key in featured) {
        final photo = byKey[text(key)];

        if (photo != null && photo.isNotEmpty) {
          selected.add(photo);
        }

        if (selected.length >= 4) {
          return selected.take(4).toList();
        }
      }
    }

    final groups = projects
        .map(imagesFor)
        .where((images) => images.isNotEmpty)
        .toList();

    for (var index = 0; index < 4; index++) {
      for (final images in groups) {
        if (index < images.length) {
          selected.add(images[index]);
        }

        if (selected.length >= 4) {
          return selected.take(4).toList();
        }
      }
    }

    return selected.take(4).toList();
  }

`;

  s = s.slice(0,start) + method + s.slice(end);

  staged.set(path,s);
}

// PART 2: Dedicated reply-only backend operation.
// Never overwrite customer review text, name, rating,
// moderation status, publication date or email.

const engagement =
  'backend/contractor-profile-engagement.mjs';

let backend = read(engagement);

const replyMethod = `
  async function replyToReview(contractorId,id,body){
    ready();
    validateId(id);

    if(typeof body?.businessReply !== 'string'){
      fail(400,'Enter a valid business reply.');
    }

    const reply=body.businessReply.trim();

    if(reply.length>3000){
      fail(400,'Business reply cannot exceed 3000 characters.');
    }

    return transaction(async(query)=>{
      const [submission]=await query(
        "SELECT id,moderation_status FROM contractor_profile_review_submissions WHERE contractor_id=? AND id=? FOR UPDATE",
        contractorId,id
      );

      if(!submission){
        fail(404,'Review unavailable.');
      }

      if(submission.moderation_status!=='approved'){
        fail(409,'Approve this review before replying.');
      }

      const [published]=await query(
        "SELECT id FROM contractor_profile_reviews WHERE contractor_id=? AND id=? AND published=1 FOR UPDATE",
        contractorId,id
      );

      if(!published){
        fail(404,'Published review unavailable.');
      }

      await query(
        "UPDATE contractor_profile_reviews SET business_reply=? WHERE contractor_id=? AND id=?",
        reply,contractorId,id
      );

      return {success:true,businessReply:reply};
    });
  }

`;

assert(!backend.includes('async function replyToReview'));

backend = replace(
  backend,
  '  async function moderateReview(contractorId,id,status){',
  replyMethod +
  '  async function moderateReview(contractorId,id,status){'
);

backend = replace(
  backend,
  'reviews,moderateReview,assertManualReview,adminInbox,adminCounts',
  'reviews,moderateReview,replyToReview,assertManualReview,adminInbox,adminCounts'
);

staged.set(engagement,backend);

// PART 3: Reply editor in the existing contractor
// review submissions admin section.
//
// Uses a dedicated action, not the legacy manual
// review editor or moderation operation.

const admin =
  'admin/app/contractors/[id]/engagement-section.js';

let ui = read(admin);

ui = replace(
  ui,
  "  const [error,setError]=useState('');",
  `  const [error,setError]=useState('');
  const [replyDrafts,setReplyDrafts]=useState({});
  const [replyNotice,setReplyNotice]=useState('');`
);

ui = replace(
  ui,
  '  return <section className={ui.panel}>',
  `  async function saveReply(item){
    if(busy)return;

    setBusy(item.id);
    setError('');
    setReplyNotice('');

    try{
      const businessReply=replyDrafts[item.id]??
        item.businessReply??'';

      await request('replyToReview',item.id,{
        businessReply
      });

      setReplyNotice(
        businessReply.trim()
          ? 'Business reply saved.'
          : 'Business reply removed.'
      );

      await load();
      await refresh?.();
    }catch(e){
      setError(e.message);
    }finally{
      setBusy(null);
    }
  }

  return <section className={ui.panel}>`
);

ui = replace(
  ui,
  '    {loading&&<p>Loading...</p>}',
  `    {replyNotice&&<p role="status">{replyNotice}</p>}
    {loading&&<p>Loading...</p>}`
);

ui = replace(
  ui,
  '      <div className={ui.actions}>',
  `      {!messages&&item.status==='approved'&&
        <div style={{marginTop:16}}>
          <label style={{display:'block',fontWeight:600}}>
            Business reply
            <textarea
              rows={4}
              maxLength={3000}
              disabled={!!busy}
              value={replyDrafts[item.id]??item.businessReply??''}
              onChange={event=>setReplyDrafts(previous=>({
                ...previous,
                [item.id]:event.target.value
              }))}
              style={{
                display:'block',
                width:'100%',
                marginTop:8,
                padding:10,
                border:'1px solid #ccc',
                borderRadius:4,
                resize:'vertical'
              }}
              placeholder="Write a public response to this customer"
            />
          </label>
          <small>
            {(replyDrafts[item.id]??item.businessReply??'').length}/3000
          </small>
          <div className={ui.actions}>
            <button
              type="button"
              className="button-primary"
              disabled={!!busy}
              onClick={()=>saveReply(item)}>
              Save business reply
            </button>
          </div>
        </div>}
      <div className={ui.actions}>`
);

staged.set(admin,ui);

for(const [path,source] of staged){
  fs.writeFileSync(path,source);
  console.log('UPDATED:',path);
}

console.log('QC085 implementation staged.');
console.log('Reply route and admin action bridge require integration before deployment.');