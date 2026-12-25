const fs = require('fs');
const assert = require('assert');

const root = 'lib/features/home/presentation/screens/';
const customer = 'customer_app/' + root;
const profile = 'contractor_public_profile.dart';
const ideas = 'qc_ideas_collections.dart';

const read = p => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

let shared = read(root + ideas);
let contractor = read(root + profile);
let client = read(customer + profile);

function replace(source, pattern, value, label) {
  assert(pattern.test(source), 'Missing anchor: ' + label);
  return source.replace(pattern, value);
}

shared = replace(shared,
  /fillColor: const Color\(0xfff5f5f5\)/,
  'fillColor: Colors.white',
  'Search background');

shared = replace(shared,
  /borderRadius: BorderRadius.circular\(28\),\s*borderSide: BorderSide.none,/,
  'borderRadius: BorderRadius.circular(16),\n borderSide: const BorderSide(color: Color(0xffcccccc)),',
  'Search radius');

shared = replace(shared,
  /const Text\(\s*'Ideas for you',[\s\S]*?\),\s*const SizedBox\(height: 12\),/,
  '',
  'Old global Ideas heading');

const start = shared.indexOf('for (final category in widget.lists)');
assert(start >= 0, 'Category loop missing');

const end = shared.lastIndexOf('      ],');
assert(end > start, 'Category loop boundary missing');

shared = shared.slice(0, start) + `for (final category in widget.lists)
          Padding(
            padding: const EdgeInsets.only(bottom: 24),
            child: InkWell(
              borderRadius: BorderRadius.circular(16),
              onTap: () => openCategory(category),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Ideas for you',
                    style: TextStyle(
                      fontSize: 12,
                      color: Color(0xff666666),
                      fontWeight: FontWeight.w400,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    text(category['name']),
                    style: const TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  const SizedBox(height: 12),
                  ClipRRect(
                    borderRadius: BorderRadius.circular(16),
                    child: LayoutBuilder(
                      builder: (context, constraints) {
                        final photos = projectsFor(category)
                            .expand(imagesFor).toSet().take(4).toList();
                        if (photos.isEmpty) {
                          return const SizedBox(
                            height: 72,
                            child: Center(child: Text('Explore this category')),
                          );
                        }
                        return SizedBox(
                          height: (constraints.maxWidth * 0.46)
                              .clamp(145.0, 240.0).toDouble(),
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              for (var i = 0; i < photos.length; i++)
                                Expanded(
                                  child: Padding(
                                    padding: EdgeInsets.only(
                                      right: i == photos.length - 1 ? 0 : 2,
                                    ),
                                    child: widget.image(photos[i]),
                                  ),
                                ),
                            ],
                          ),
                        );
                      },
                    ),
                  ),
                ],
              ),
            ),
          ),
` + shared.slice(end);

// Remove only the now-unused old contractor preview method.
const preview = contractor.match(
  /^  Widget _listPreview\([\s\S]*?(?=^  (?:Widget|Future<|void|String|List<|bool|@override)\b)/m
);
assert(preview, 'Old contractor preview boundary missing');
assert((contractor.match(/\b_listPreview\b/g) || []).length === 1,
  'Old preview still referenced');
contractor = contractor.replace(preview[0], '');

// Customer: reuse existing category data and media helpers.
assert(!client.includes("import 'qc_ideas_collections.dart';"),
  'Customer Ideas already integrated');

client = "import 'qc_ideas_collections.dart';\n" + client;

client = replace(client,
  /final books = _records\(p\['ideabooks'\]\);/,
  "final books = _records(p['ideabooks']);\n    final ideas = _records(p['listCategories']);",
  'Customer category data');

client = replace(client,
  /if \(books.isNotEmpty\) 'ideabooks': 'Ideabooks',/,
  "if (ideas.isNotEmpty) 'ideas': 'Ideas',\n      if (books.isNotEmpty) 'ideabooks': 'Ideabooks',",
  'Customer profile navigation');

client = replace(client,
  /if \(books.isNotEmpty\)\s*_section\('ideabooks',/,
  `if (ideas.isNotEmpty)
    _section('ideas', 'Ideas', [
      QcIdeasCollections(
        lists: ideas,
        projects: _records(p['projects']),
        image: (id) => _image(id),
        openProject: (project) {
          Navigator.of(context).push(MaterialPageRoute(
            builder: (context) => Scaffold(
              backgroundColor: Colors.white,
              appBar: AppBar(title: Text(_text(project['name']))),
              body: SingleChildScrollView(
                padding: const EdgeInsets.all(16),
                child: _cards([project]),
              ),
            ),
          ));
        },
      ),
    ]),
  if (books.isNotEmpty)
    _section('ideabooks',`,
  'Customer Ideas section');

// Write only after all anchors have been verified.
fs.writeFileSync(root + ideas, shared);
fs.writeFileSync(customer + ideas, shared);
fs.writeFileSync(root + profile, contractor);
fs.writeFileSync(customer + profile, client);

console.log('Native Ideas parity patch applied to both apps.');