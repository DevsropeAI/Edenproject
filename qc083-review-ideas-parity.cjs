const fs=require('fs');
const assert=require('assert');
const staged=new Map();

const read=p=>fs.readFileSync(p,'utf8').replace(/\r\n/g,'\n');

function replace(source,from,to){
  assert(source.includes(from),'Missing anchor: '+from);
  return source.replace(from,to);
}

const page='qualitycopilotwebsite/app/[slug]/page.tsx';

let s=read(page);

s="import {QcReviewText} from '../../components/qc-review-text';\n"+s;

s=replace(s,
  '<ReadMore text={review.message}/>',
  '<QcReviewText text={review.message}/>'
);

s=replace(s,
`{review.businessReply && <div className="cp-review-reply">
            <strong>Comment from {c.businessName}:</strong>
            <ReadMore text={review.businessReply}/>
          </div>}`,
`{review.businessReply && <div className="cp-review-reply qc-business-reply">
            <span className="qc-reply-avatar">
              {c.logo
                ? <img src={url(c.logo)} alt="" loading="lazy"/>
                : c.businessName.slice(0,1).toUpperCase()}
            </span>
            <div className="qc-reply-content">
              <strong>Comment from {c.businessName}:</strong>
              <QcReviewText text={review.businessReply}/>
            </div>
          </div>}`
);

s=replace(s,
"{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}",
`{Array.from({length:5},(_,index)=><span
                key={index}
                className={index<review.rating!?'qc-star-filled':'qc-star-empty'}
                aria-hidden="true">★</span>)}`
);

staged.set(page,s);

const css='qualitycopilotwebsite/components/profile-sections-v4.css';

staged.set(css,read(css)+`

/* Review presentation: shared mobile and desktop. */

.cp-profile #reviews .cp-section-heading {
  display:flex;
  flex-direction:column;
  align-items:stretch;
  gap:16px;
}

.cp-profile #reviews .cp-section-heading h2 {
  font-size:16px;
  font-weight:600;
  line-height:1.4;
}

.cp-profile #reviews .cp-section-heading button {
  width:100%;
  min-height:46px;
  border:1px solid #222;
  background:#f7f7f7;
  color:#222;
  border-radius:3px;
  font-size:16px;
  font-weight:500;
}

.cp-profile #reviews .cp-review {
  padding:20px 0;
  border-bottom:1px solid #e5e5e5;
  font-size:16px;
  line-height:1.45;
}

.cp-profile #reviews .cp-review header {
  display:flex;
  align-items:center;
  justify-content:space-between;
  flex-wrap:nowrap;
  gap:10px;
}

.cp-profile #reviews .qc-review-author {
  min-width:0;
  flex:1;
}

.cp-profile #reviews .qc-review-author h3 {
  overflow-wrap:anywhere;
  font-size:16px;
  font-weight:600;
  margin:0;
}

.cp-profile #reviews .qc-review-avatar {
  width:40px;
  height:40px;
  flex:0 0 40px;
  border-radius:50%;
  background:#d88943;
  color:#fff;
}

.cp-profile #reviews .cp-review-stars {
  display:flex;
  flex-shrink:0;
  gap:1px;
  font-size:17px;
}

.qc-star-filled {
  color:#f5b82e;
}

.qc-star-empty {
  color:#f2e4b9;
}

.qc-review-text {
  min-width:0;
}

.qc-review-text p {
  font-size:16px;
  line-height:1.45;
  margin:0;
  white-space:pre-wrap;
  overflow-wrap:anywhere;
}

.qc-review-text p.collapsed {
  display:-webkit-box;
  -webkit-box-orient:vertical;
  -webkit-line-clamp:3;
  overflow:hidden;
}

.qc-review-text p.expanded {
  display:block;
}

.qc-review-text button {
  display:inline-flex;
  align-items:center;
  gap:3px;
  border:0;
  background:none;
  color:#222;
  font:inherit;
  font-size:14px;
  font-weight:600;
  padding:6px 0;
  cursor:pointer;
}

.cp-profile #reviews .qc-business-reply {
  display:flex;
  align-items:flex-start;
  gap:10px;
  background:#fff;
  border:0;
  padding:0;
  margin:20px 0 0;
}

.qc-reply-avatar {
  display:grid;
  place-items:center;
  flex:0 0 40px;
  width:40px;
  height:40px;
  overflow:hidden;
  border-radius:50%;
  background:#eee;
}

.qc-reply-avatar img {
  width:100%;
  height:100%;
  object-fit:cover;
}

.qc-reply-content {
  flex:1;
  min-width:0;
}

.qc-reply-content strong {
  display:block;
  font-size:16px;
  font-weight:600;
  margin-bottom:6px;
}
`);

const search='qualitycopilotwebsite/components/contractor-list-search.tsx';

let listSearch=read(search);

listSearch=replace(listSearch,
  '<h2 className="qc-ideas-heading">Ideas for you</h2>',
  ''
);

staged.set(search,listSearch);

const ideasCss='qualitycopilotwebsite/components/qc-ideas-v5.css';

staged.set(ideasCss,read(ideasCss)+`

.qc-ideas-section .qc-ideas-search {
  background:#fff;
  border:1px solid #dedede;
  border-radius:16px;
  min-height:44px;
}

.qc-ideas-section .qc-ideas-search input {
  font-size:16px;
}

.qc-ideas-section .qc-ideas-search-wrap {
  margin-bottom:24px;
}

.qc-ideas-section .cp-list-preview-tiles {
  gap:2px;
  border-radius:16px;
  overflow:hidden;
}
`);

const nativePaths=[
  'lib/features/home/presentation/screens/qc_ideas_collections.dart',
  'customer_app/lib/features/home/presentation/screens/qc_ideas_collections.dart'
];

for(const path of nativePaths){
  let dart=read(path);

  const start=dart.indexOf('  List<Map> projectsFor(Map category)');
  const end=dart.indexOf('  List<String> imagesFor(Map project)',start);

  assert(start>=0&&end>start);

  dart=dart.slice(0,start)+`  List<Map> projectsFor(Map category) {
    final raw = category['projectIds'];
    if (raw is! List) return <Map>[];
    final byId = {
      for (final project in widget.projects)
        text(project['id']): project,
    };
    return raw.map(text)
        .where(byId.containsKey)
        .map((id) => byId[id]!)
        .toList();
  }

`+dart.slice(end);

  const searchStart=dart.indexOf('    final matches = widget.lists');
  const searchEnd=dart.indexOf('    return Column(',searchStart);

  assert(searchStart>=0&&searchEnd>searchStart);

  dart=dart.slice(0,searchStart)+String.raw`    final words = query.trim().toLowerCase()
        .split(RegExp(r'\s+'))
        .where((word) => word.isNotEmpty);

    final matches = widget.lists.where((category) {
      final searchable = [
        text(category['name']),
        ...projectsFor(category).map((p) => text(p['name'])),
      ].join(' ').toLowerCase();

      return words.every(searchable.contains);
    }).toList();

`+dart.slice(searchEnd);

  staged.set(path,dart);
}

for(const [path,source] of staged){
  fs.writeFileSync(path,source);
  console.log('UPDATED:',path);
}

console.log('QC083 presentation updated.');