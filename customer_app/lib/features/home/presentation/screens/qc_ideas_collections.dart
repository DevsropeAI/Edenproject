import 'package:flutter/material.dart';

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
    if (raw is! List) return <Map>[];
    final byId = {
      for (final project in widget.projects) text(project['id']): project,
    };
    return raw
        .map(text)
        .where(byId.containsKey)
        .map((id) => byId[id]!)
        .toList();
  }

  List<String> imagesFor(Map project) {
    final raw = project['images'];
    return <String>{
      if (text(project['cover']).isNotEmpty) text(project['cover']),
      if (raw is List) ...raw.map(text).where((s) => s.isNotEmpty),
    }.toList();
  }

  List<String> previewPhotos(Map category) {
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
    Navigator.of(context).push(
      MaterialPageRoute(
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
                            style: const TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.w500,
                            ),
                          ),
                          Text(
                            images.length.toString() + ' photos',
                            style: const TextStyle(
                              fontSize: 12,
                              color: Colors.grey,
                            ),
                          ),
                        ],
                      ),
                    );
                  },
                ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    if (widget.lists.isEmpty) return const SizedBox.shrink();
    final words = query
        .trim()
        .toLowerCase()
        .split(RegExp(r'\s+'))
        .where((word) => word.isNotEmpty);

    final matches = widget.lists.where((category) {
      final searchable = [
        text(category['name']),
        ...projectsFor(category).map((p) => text(p['name'])),
      ].join(' ').toLowerCase();

      return words.every(searchable.contains);
    }).toList();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        TextField(
          controller: controller,

          textInputAction: TextInputAction.search,
          onSubmitted: (_) {
            if (matches.isNotEmpty) {
              openCategory(matches.first);
            }
          },
          onTap: () => setState(() => searching = true),
          onChanged: (value) => setState(() {
            query = value;
            searching = true;
          }),
          decoration: InputDecoration(
            hintText: 'Search for ideas',
            prefixIcon: const Icon(Icons.search),
            suffixIcon: searching
                ? IconButton(
                    icon: const Icon(Icons.close),
                    onPressed: () {
                      controller.clear();
                      FocusScope.of(context).unfocus();
                      setState(() {
                        query = '';
                        searching = false;
                      });
                    },
                  )
                : null,
            filled: true,
            fillColor: Colors.white,
            isDense: true,
            border: OutlineInputBorder(
              borderRadius: BorderRadius.circular(16),
              borderSide: const BorderSide(color: Color(0xffcccccc)),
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

        for (final category in widget.lists.take(1))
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
                        final photos = previewPhotos(category);
                        if (photos.isEmpty) {
                          return const SizedBox(
                            height: 72,
                            child: Center(child: Text('Explore this category')),
                          );
                        }
                        return SizedBox(
                          height: (constraints.maxWidth * 0.46)
                              .clamp(145.0, 240.0)
                              .toDouble(),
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
      ],
    );
  }
}
