const fs = require('fs');
const assert = require('assert');

const root = 'lib/features/home/presentation/screens/';
const customer = 'customer_app/' + root;
const filename = 'contractor_public_profile.dart';

const contractor = fs.readFileSync(root + filename, 'utf8').replace(/\r\n/g, '\n');
const client = fs.readFileSync(customer + filename, 'utf8').replace(/\r\n/g, '\n');

const shared = `import 'package:flutter/material.dart';

class QcIdeasCollections extends StatefulWidget {
  const QcIdeasCollections({
    super.key,
    required this.lists,
    required this.projects,
    required this.image,
    required this.openProject,
  });

  final List<Map> lists;
  final List<Map> projects;
  final Widget Function(String) image;
  final void Function(Map) openProject;

  @override
  State<QcIdeasCollections> createState() => _QcIdeasCollectionsState();
}

class _QcIdeasCollectionsState extends State<QcIdeasCollections> {
  final controller = TextEditingController();
  bool searching = false;
  String query = '';

  String text(dynamic value) => value?.toString() ?? '';

  List<Map> projectsFor(Map category) {
    final raw = category['projectIds'];
    final ids = raw is List ? raw.map(text).toSet() : <String>{};
    return widget.projects.where((p) => ids.contains(text(p['id']))).toList();
  }

  List<String> imagesFor(Map project) {
    final raw = project['images'];
    return <String>{
      if (text(project['cover']).isNotEmpty) text(project['cover']),
      if (raw is List) ...raw.map(text).where((s) => s.isNotEmpty),
    }.toList();
  }

  @override
  void dispose() {
    controller.dispose();
    super.dispose();
  }

  void openCategory(Map category) {
    FocusScope.of(context).unfocus();
    controller.clear();
    setState(() {
      query = '';
      searching = false;
    });
    final projects = projectsFor(category);
    Navigator.of(context).push(MaterialPageRoute(
      builder: (context) => Scaffold(
        backgroundColor: Colors.white,
        appBar: AppBar(title: Text(text(category['name']))),
        body: projects.isEmpty
          ? const Center(child: Text('No projects in this category yet.'))
          : GridView.builder(
              padding: const EdgeInsets.all(16),
              gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(
                maxCrossAxisExtent: 260,
                mainAxisSpacing: 16,
                crossAxisSpacing: 16,
                childAspectRatio: 0.78,
              ),
              itemCount: projects.length,
              itemBuilder: (context, index) {
                final project = projects[index];
                final images = imagesFor(project);
                return InkWell(
                  onTap: () => widget.openProject(project),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Expanded(
                        child: SizedBox(
                          width: double.infinity,
                          child: images.isEmpty
                            ? const ColoredBox(
                                color: Color(0xffeeeeee),
                                child: Icon(Icons.image_outlined),
                              )
                            : widget.image(images.first),
                        ),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        text(project['name']),
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w500),
                      ),
                      Text(
                        images.length.toString() + ' photos',
                        style: const TextStyle(fontSize: 12, color: Colors.grey),
                      ),
                    ],
                  ),
                );
              },
            ),
      ),
    ));
  }

  @override
  Widget build(BuildContext context) {
    if (widget.lists.isEmpty) return const SizedBox.shrink();
    final matches = widget.lists.where((item) =>
      text(item['name']).toLowerCase().contains(query.trim().toLowerCase())
    ).toList();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        TextField(
          controller: controller,
          onTap: () => setState(() => searching = true),
          onChanged: (value) => setState(() {
            query = value;
            searching = true;
          }),
          decoration: InputDecoration(
            hintText: 'Search for ideas',
            prefixIcon: const Icon(Icons.search),
            suffixIcon: searching ? IconButton(
              icon: const Icon(Icons.close),
              onPressed: () {
                controller.clear();
                FocusScope.of(context).unfocus();
                setState(() {
                  query = '';
                  searching = false;
                });
              },
            ) : null,
            filled: true,
            fillColor: const Color(0xfff5f5f5),
            isDense: true,
            border: OutlineInputBorder(
              borderRadius: BorderRadius.circular(28),
              borderSide: BorderSide.none,
            ),
          ),
        ),
        if (searching)
          Container(
            margin: const EdgeInsets.only(top: 6),
            constraints: const BoxConstraints(maxHeight: 240),
            decoration: BoxDecoration(
              color: Colors.white,
              border: Border.all(color: const Color(0xffdddddd)),
              borderRadius: BorderRadius.circular(12),
            ),
            child: matches.isEmpty
              ? const Padding(
                  padding: EdgeInsets.all(16),
                  child: Text('No matching ideas'),
                )
              : ListView.builder(
                  shrinkWrap: true,
                  itemCount: matches.length,
                  itemBuilder: (context, index) => ListTile(
                    title: Text(text(matches[index]['name'])),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () => openCategory(matches[index]),
                  ),
                ),
          ),
        const SizedBox(height: 24),
        const Text('Ideas for you',
          style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
        const SizedBox(height: 12),
        for (final category in widget.lists)
          Padding(
            padding: const EdgeInsets.only(bottom: 20),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(children: [
                  Expanded(child: Text(text(category['name']),
                    style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600))),
                  TextButton(
                    onPressed: () => openCategory(category),
                    child: const Text('View all'),
                  ),
                ]),
                Row(children: [
                  for (final id in projectsFor(category)
                    .expand(imagesFor).toSet().take(4))
                    Expanded(
                      child: Padding(
                        padding: const EdgeInsets.only(right: 4),
                        child: InkWell(
                          onTap: () => openCategory(category),
                          child: AspectRatio(
                            aspectRatio: 1,
                            child: widget.image(id),
                          ),
                        ),
                      ),
                    ),
                ]),
              ],
            ),
          ),
      ],
    );
  }
}
`;

const anchor = 'return _ProfileCollectionTabs(lists: lists, preview: _listPreview);';
assert(contractor.includes(anchor), 'Contractor collection anchor changed');

const updated = contractor.replace(anchor, `return QcIdeasCollections(
      lists: lists,
      projects: _records(p['projects']),
      image: (id) => _image(id),
      openProject: (project) {
        final images = <String>{
          if (_text(project['cover']).isNotEmpty) _text(project['cover']),
          ..._strings(project['images']),
        }.toList();
        final videos = _strings(project['videos']);
        if (images.isNotEmpty || videos.isNotEmpty) {
          _gallery(_text(project['name']), images, videos);
        }
      },
    );`);

assert(client.includes('Widget _cards('), 'Customer cards anchor changed');

// Install reusable component in both apps.
// Customer integration follows its actual list-category section.
fs.writeFileSync(root + 'qc_ideas_collections.dart', shared);
fs.writeFileSync(customer + 'qc_ideas_collections.dart', shared);

fs.writeFileSync(root + filename,
  "import 'qc_ideas_collections.dart';\n" + updated);

console.log('Shared native Ideas component installed.');
console.log('Contractor Ideas integration applied.');
console.log('Customer integration awaits exact section anchor.');