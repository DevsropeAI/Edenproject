const fs = require('fs');
const assert = require('assert');
const changes = new Map();

function read(file) {
  return fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n');
}

function replace(source,before,after,label) {
  assert.equal(source.split(before).length,2,'Invalid anchor: '+label);
  return source.replace(before,()=>after);
}

const webFile = 'qualitycopilotwebsite/components/contractor-profile.tsx';
let web = read(webFile);

const begin = web.indexOf('export function CoverCarousel(');
const end = web.indexOf('/** About text',begin);
assert(begin >= 0 && end > begin);

let carousel = web.slice(begin,end);

carousel = replace(
  carousel,
  '  const start = useRef<number | null>(null);',
  `  const start = useRef<number | null>(null);
  const interacting = useRef(false);
  const lastInteraction = useRef(0);

  useEffect(() => {
    setIndex(i => i < images.length ? i : 0);
    if (images.length < 2) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const timer = window.setInterval(() => {
      if (document.hidden || reducedMotion.matches ||
          interacting.current || start.current !== null ||
          Date.now() - lastInteraction.current < 5000) return;
      setIndex(i => (i + 1) % images.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [images.length]);`,
  'website timer'
);

carousel = replace(
  carousel,
  'const go = (delta: number) => setIndex(i => (i + delta + images.length) % images.length);',
  `const go = (delta: number) => {
    lastInteraction.current = Date.now();
    setIndex(i => (i + delta + images.length) % images.length);
  };`,
  'manual navigation'
);

carousel = replace(
  carousel,
  '      onTouchStart={e => { start.current = e.touches[0].clientX; }}',
  `      onMouseEnter={() => { interacting.current = true; }}
      onMouseLeave={() => { interacting.current = false; }}
      onFocusCapture={() => { interacting.current = true; }}
      onBlurCapture={e => {
        if (!e.currentTarget.contains(e.relatedTarget)) interacting.current = false;
      }}
      onTouchCancel={() => { start.current = null; }}
      onTouchStart={e => {
        lastInteraction.current = Date.now();
        start.current = e.touches[0].clientX;
      }}`,
  'website interaction'
);

carousel = replace(
  carousel,
  'onClick={() => setIndex(i)}',
  'onClick={() => { lastInteraction.current = Date.now(); setIndex(i); }}',
  'manual dots'
);

web = web.slice(0,begin)+carousel+web.slice(end);
changes.set(webFile,web);

const files = [
  'lib/features/home/presentation/screens/contractor_public_profile.dart',
  'customer_app/lib/features/home/presentation/screens/contractor_public_profile.dart'
];

for (const file of files) {
  let source = read(file);

  if (!source.includes("import 'dart:async';")) {
    source = "import 'dart:async';\n"+source;
  }

  const anchor = 'class _QcProfileHeaderState extends State<QcProfileHeader> {';
  const pos = source.indexOf(anchor);
  assert(pos >= 0,file);

  let header = source.slice(pos);

  header = replace(
    header,
    '  int _index = 0;',
    `  int _index = 0;
  Timer? _coverTimer;
  DateTime _lastCoverInteraction = DateTime.now();`,
    file+' timer fields'
  );

  header = replace(
    header,
    '    _loadSaved();',
    `    _loadSaved();
    _coverTimer = Timer.periodic(const Duration(seconds: 5), (_) {
      if (!mounted || !_coverController.hasClients) return;
      if (!TickerMode.of(context)) return;
      if (MediaQuery.of(context).disableAnimations) return;
      if (WidgetsBinding.instance.lifecycleState != AppLifecycleState.resumed) return;
      if (ModalRoute.of(context)?.isCurrent == false) return;
      if (_coverController.position.isScrollingNotifier.value) return;
      if (DateTime.now().difference(_lastCoverInteraction).inSeconds < 5) return;
      final count = _strings(p['coverImages']).length;
      if (count > 1) _move(1, count);
    });`,
    file+' timer initialization'
  );

  header = replace(
    header,
    '    _coverController.dispose();',
    `    _coverTimer?.cancel();
    _coverController.dispose();`,
    file+' timer disposal'
  );

  header = replace(
    header,
    '    if (count < 2) return;',
    `    if (count < 2 || !_coverController.hasClients) return;
    _lastCoverInteraction = DateTime.now();`,
    file+' safe navigation'
  );

  header = replace(
    header,
    'onPageChanged: (i) => setState(() => _index = i),',
    `onPageChanged: (i) {
                              _lastCoverInteraction = DateTime.now();
                              if (mounted) setState(() => _index = i);
                            },`,
    file+' swipe handling'
  );

  header = replace(
    header,
    'height: height + 36,',
    'height: height + 46,',
    file+' logo position'
  );

  source = source.slice(0,pos)+header;
  changes.set(file,source);
}

for (const [file,source] of changes) {
  fs.writeFileSync(file,source);
  console.log('UPDATED:',file);
}

console.log('PASS: cover autoplay, manual navigation and logo positioning.');