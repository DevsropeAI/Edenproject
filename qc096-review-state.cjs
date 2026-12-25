const fs=require('fs');
const assert=require('assert');

const file='qualitycopilotwebsite/components/qc-review-like.tsx';
let source=fs.readFileSync(file,'utf8');

assert(source.includes('useEffect,useState'));
source=source.replace(
  'useEffect,useState',
  'useEffect,useRef,useState'
);

assert(source.includes("const [count,setCount]"));
source=source.replace(
  'const [count,setCount]',
  'const revision=useRef(0);\n  const [count,setCount]'
);

source=source.replace(
  'const controller=new AbortController();',
  'const controller=new AbortController();\n    const current=revision.current;'
);

source=source.replace(
  'if(controller.signal.aborted)return;',
  'if(controller.signal.aborted||current!==revision.current)return;'
);

source=source.replace(
  'async function update(){',
  'async function update(nextLiked=!liked){'
);

source=source.replace(
  'setBusy(true);',
  'revision.current++;\n    setBusy(true);'
);

source=source.replace(
  'JSON.stringify({liked:!liked})',
  'JSON.stringify({liked:nextLiked})'
);

source=source.replace(
  'onClick={update}',
  'onClick={()=>void update()}'
);

source=source.replace(
  'void update();',
  'void update(true);'
);

assert(source.includes('liked:nextLiked'));
assert(source.includes('current!==revision.current'));
fs.writeFileSync(file,source);
console.log('Review state protection updated.');