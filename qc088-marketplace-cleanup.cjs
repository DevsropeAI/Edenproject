const fs=require('fs');
const assert=require('assert');

const paths=[
  'lib/features/home/presentation/screens/marketplace_screens.dart',
  'customer_app/lib/features/home/presentation/screens/marketplace_screens.dart'
];

const staged=new Map();

for(const path of paths){
  const source=fs.readFileSync(path,'utf8');
  const pattern=/^[ \t]*(?:static\s+)?const[ \t]+(?:Color[ \t]+)?_mint[ \t]*=[^;\r\n]+;[ \t]*(?:\r?\n|$)/gm;
  const matches=[...source.matchAll(pattern)];

  console.log(path);
  console.log('Declarations:',matches.length);

  if(matches.length===0)continue;

  assert(matches.length===1,'Multiple declarations found');

  const line=source.slice(0,matches[0].index).split('\n').length;

  assert(line===60,'Declaration location changed; inspect before removal');

  staged.set(path,source.replace(pattern,''));
}

for(const [path,source] of staged){
  fs.writeFileSync(path,source);
  console.log('Removed analyzer-confirmed unused declaration:',path);
}