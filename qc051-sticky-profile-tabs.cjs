const fs = require('fs');
const assert = require('node:assert/strict');

const paths = [
  'lib/features/home/presentation/screens/contractor_public_profile.dart',
  'customer_app/lib/features/home/presentation/screens/contractor_public_profile.dart'
];

const staged = [];

function replace(text, before, after) {
  assert.equal(text.split(before).length, 2, 'Anchor mismatch: '+before.slice(0,100));
  return text.replace(before, after);
}

for (const path of paths) {
  const original = fs.readFileSync(path,'utf8');
  let text = original.replace(/\r\n/g,'\n');

  assert(!text.includes('class _QcStickyTabsDelegate'));

  const stateAnchor = "  String _qcActiveSection = 'projects';";

  const stateCode = `
  final _qcScrollController = ScrollController();
  final _qcViewportKey = GlobalKey();
  final _qcTabsKey = GlobalKey();
  bool _qcNavigating = false;

  @override
  void initState() {
    super.initState();
    _qcScrollController.addListener(_qcTrackSection);
  }

  @override
  void dispose() {
    _qcScrollController.removeListener(_qcTrackSection);
    _qcScrollController.dispose();
    super.dispose();
  }

  void _qcTrackSection() {
    if (!mounted || _qcNavigating) return;

    final viewport = _qcViewportKey.currentContext?.findRenderObject();

    if (viewport is! RenderBox || !viewport.hasSize) return;

    final viewportTop = viewport.localToGlobal(Offset.zero).dy;
    final threshold = viewportTop + 70;

    String active = 'projects';
    double nearest = double.negativeInfinity;

    for (final entry in _keys.entries) {
      final box = entry.value.currentContext?.findRenderObject();

      if (box is! RenderBox || !box.attached || !box.hasSize) continue;

      final top = box.localToGlobal(Offset.zero).dy;

      if (top <= threshold && top > nearest) {
        nearest = top;
        active = entry.key;
      }
    }

    if (active != _qcActiveSection) {
      setState(() => _qcActiveSection = active);
    }
  }

  Future<void> _qcNavigate(String id) async {
    if (!_qcScrollController.hasClients) return;

    final target = _keys[id]?.currentContext?.findRenderObject();
    final viewport = _qcViewportKey.currentContext?.findRenderObject();

    if (target is! RenderBox || viewport is! RenderBox ||
        !target.hasSize || !viewport.hasSize) return;

    final position = _qcScrollController.position;
    final targetTop = target.localToGlobal(Offset.zero).dy;
    final viewportTop = viewport.localToGlobal(Offset.zero).dy;

    final destination = (
      position.pixels + targetTop - viewportTop - 61
    ).clamp(0.0, position.maxScrollExtent).toDouble();

    _qcNavigating = true;
    setState(() => _qcActiveSection = id);

    try {
      await _qcScrollController.animateTo(
        destination,
        duration: const Duration(milliseconds: 350),
        curve: Curves.easeInOut,
      );
    } finally {
      _qcNavigating = false;
      if (mounted) _qcTrackSection();
    }
  }
`;

  const stateStart = text.indexOf(stateAnchor);
  assert(stateStart>=0);

  const stateEnd = text.indexOf('\nclass ',stateStart);
  assert(stateEnd>stateStart);

  const stateBody = text.slice(stateStart,stateEnd);

  assert(!stateBody.includes('void initState()'));
  assert(!stateBody.includes('void dispose()'));

  text = replace(text,stateAnchor,stateAnchor+'\n'+stateCode);

  const scrollStart = text.indexOf(
    '          child: SingleChildScrollView(\n            padding: const EdgeInsets.all(16),\n            child: Column(',
    text.indexOf(stateAnchor)
  );

  assert(scrollStart>=0);

  const headerStart = text.indexOf('                QcProfileHeader(',scrollStart);
  const tabsStart = text.indexOf('                Container(\n                  height: 53,',headerStart);
  const highlightStart = text.indexOf('                _qcHighlight(),',tabsStart);

  assert(headerStart>scrollStart);
  assert(tabsStart>headerStart);
  assert(highlightStart>tabsStart);

  const header = text.slice(headerStart,tabsStart).trim();
  let tabs = text.slice(tabsStart,highlightStart).trim();

  const oldTapStart = tabs.indexOf('onTap: () {');
  const oldTapEnd = tabs.indexOf('child: Container(',oldTapStart);

  assert(oldTapStart>=0 && oldTapEnd>oldTapStart);
  assert(tabs.slice(oldTapStart,oldTapEnd).includes('Scrollable.ensureVisible'));

  tabs = tabs.slice(0,oldTapStart)+
    'onTap: () => _qcNavigate(section.key),\n'+
    tabs.slice(oldTapEnd);

  tabs = tabs.replace(/,\s*$/,'');

  const closingAnchor = [
    '              ],',
    '            ),',
    '          ),',
    '        ),',
    '      ),',
    '    );',
    '  }',
    '}'
  ].join('\n');

  const closingStart = text.indexOf(closingAnchor,highlightStart);

  assert(closingStart>highlightStart);

  const body = text.slice(highlightStart,closingStart);

  const newScroll = `
          child: CustomScrollView(
            key: _qcViewportKey,
            controller: _qcScrollController,
            slivers: [
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
                  child: ${header.replace(/,\s*$/,'')},
                ),
              ),
              SliverPersistentHeader(
                key: _qcTabsKey,
                pinned: true,
                delegate: _QcStickyTabsDelegate(
                  child: ${tabs},
                ),
              ),
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
${body}
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}`;

  text = text.slice(0,scrollStart)+newScroll+
    text.slice(closingStart+closingAnchor.length);

  const delegate = `

class _QcStickyTabsDelegate extends SliverPersistentHeaderDelegate {
  const _QcStickyTabsDelegate({required this.child});

  final Widget child;

  @override
  double get minExtent => 53;

  @override
  double get maxExtent => 53;

  @override
  Widget build(
    BuildContext context,
    double shrinkOffset,
    bool overlapsContent,
  ) {
    return Material(
      color: Colors.white,
      elevation: overlapsContent ? 1 : 0,
      child: SizedBox.expand(child: child),
    );
  }

  @override
  bool shouldRebuild(covariant _QcStickyTabsDelegate oldDelegate) {
    return oldDelegate.child != child;
  }
}

`;

  text += delegate;

  staged.push({
    path,
    content: original.includes('\r\n')
      ?text.replace(/\n/g,'\r\n')
      :text
  });
}

// Validate both files before writing either.
for (const file of staged) {
  fs.writeFileSync(file.path,file.content);
  console.log('Updated: '+file.path);
}

console.log('QC-051 sticky navigation patch complete.');