const fs=require('fs');
const assert=require('assert');
const staged=new Map();

const read=p=>fs.readFileSync(p,'utf8').replace(/\r\n/g,'\n');

const page='qualitycopilotwebsite/app/[slug]/page.tsx';

let s=read(page);

const oldLogo=`<span className="qc-reply-avatar">
              {c.logo
                ? <img src={url(c.logo)} alt="" loading="lazy"/>
                : c.businessName.slice(0,1).toUpperCase()}
            </span>`;

assert(s.includes(oldLogo),'Reply logo anchor missing');

s=s.replace(oldLogo,
  '<QcReplyLogo slug={c.slug} name={c.businessName}/>'
);

s="import {QcReplyLogo} from '../../components/qc-reply-logo';\n"+s;

staged.set(page,s);

const search='qualitycopilotwebsite/components/contractor-list-search.tsx';

staged.set(search,read(search).replace(/[ \t]+$/gm,''));

const nativePaths=[
  'lib/features/home/presentation/screens/qc_ideas_collections.dart',
  'customer_app/lib/features/home/presentation/screens/qc_ideas_collections.dart'
];

for(const path of nativePaths){
  let dart=read(path);

  const anchor='controller: controller,\n';

  assert(dart.includes(anchor));

  dart=dart.replace(anchor,anchor+`
          textInputAction: TextInputAction.search,
          onSubmitted: (_) {
            if (matches.isNotEmpty) {
              openCategory(matches.first);
            }
          },
`);

  const oldPhotos=`final photos = projectsFor(category)
                            .expand(imagesFor)
                            .toSet()
                            .take(4)
                            .toList();`;

  assert(dart.includes(oldPhotos),'Preview photos anchor missing');

  dart=dart.replace(oldPhotos,
    'final photos = previewPhotos(category);'
  );

  const methodAnchor='  @override\n  void dispose()';

  assert(dart.includes(methodAnchor));

  dart=dart.replace(methodAnchor,`
  List<String> previewPhotos(Map category) {
    final groups = projectsFor(category)
        .map(imagesFor)
        .where((images) => images.isNotEmpty)
        .toList();

    final selected = <String>{};

    // Distribute previews across the selected projects.
    // Explicit featured media keys will be resolved separately.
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

`+methodAnchor);

  staged.set(path,dart);
}

for(const [path,source] of staged){
  fs.writeFileSync(path,source);
  console.log('UPDATED:',path);
}

console.log('QC084 presentation fixes applied.');