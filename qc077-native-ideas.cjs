const fs=require('fs');
const assert=require('assert');

const root='lib/features/home/presentation/screens/';
const customer='customer_app/'+root;
const filename='contractor_public_profile.dart';

const read=p=>fs.readFileSync(p,'utf8').replace(/\r\n/g,'\n');

let contractor=read(root+filename);
let client=read(customer+filename);

const start=contractor.indexOf('class _ProfileCollectionTabs extends');
const end=contractor.indexOf('\nclass ',contractor.indexOf('class _ProfileCollectionTabsState extends'));

assert(start>=0&&end>start,'Collection class missing');

let collection=contractor.slice(start,end);

collection=collection.replace(
'const _ProfileCollectionTabs({required this.lists, required this.preview});',
'const _ProfileCollectionTabs({required this.lists, required this.preview, required this.onSelected});'
);

collection=collection.replace(
'final Widget Function(Map) preview;',
'final Widget Function(Map) preview;\n  final void Function(Map) onSelected;'
);

collection=collection.replace(
'void select(Map item) {',
'void select(Map item) {\n    widget.onSelected(item);'
);

assert(collection.includes('widget.onSelected(item)'));

const previewStart=contractor.indexOf('  Widget _collectionTabs(List<Map> lists)');
const previewEnd=contractor.indexOf('  Widget _detail(',previewStart);

assert(previewStart>=0&&previewEnd>previewStart);

let methods=contractor.slice(previewStart,previewEnd);

methods=methods.replace(
'return _ProfileCollectionTabs(lists: lists, preview: _listPreview);',
'return _ProfileCollectionTabs(lists: lists, preview: _listPreview, onSelected: _qcOpenIdea);'
);

const urlStart=methods.indexOf('    final url = _websitePath(');
assert(urlStart>=0);

const urlEnd=methods.indexOf('    return Padding(',urlStart);
assert(urlEnd>urlStart);

methods=methods.slice(0,urlStart)+methods.slice(urlEnd);
methods=methods.replaceAll('() => _open(url)','() => _qcOpenIdea(list)');

const navigation=`
  void _qcOpenIdea(Map list) {
    final ids = _strings(list['projectIds']).toSet();
    final projects = _records(p['projects'])
        .where((project) => ids.contains(project['id']))
        .toList();

    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (context) => Scaffold(
          backgroundColor: Colors.white,
          appBar: AppBar(
            backgroundColor: Colors.white,
            foregroundColor: Colors.black,
            elevation: 0,
            title: Text(_text(list['name'])),
          ),
          body: SafeArea(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    _text(list['name']),
                    style: const TextStyle(
                      fontSize: 22,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    projects.length.toString() + ' Projects',
                    style: const TextStyle(color: Colors.black54),
                  ),
                  const SizedBox(height: 20),
                  _cards(projects),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

`;

assert(contractor.includes('Widget _cards('),'Contractor cards unavailable');
assert(client.includes('Widget _cards('),'Customer cards unavailable');
assert(client.includes("p['projects']"),'Customer profile data unavailable');

contractor=contractor.slice(0,previewStart)+navigation+methods+contractor.slice(previewEnd);
contractor=contractor.slice(0,start)+collection+contractor.slice(end);

if(!client.includes('class _ProfileCollectionTabs extends')){
  client+='\n'+collection+'\n';
}

if(!client.includes('Widget _collectionTabs(')){
  const anchor='  Widget _cards(';
  assert(client.includes(anchor));
  client=client.replace(anchor,navigation+methods+anchor);
}

fs.writeFileSync(root+filename,contractor);
fs.writeFileSync(customer+filename,client);

console.log('Native Ideas navigation prepared in both apps.');