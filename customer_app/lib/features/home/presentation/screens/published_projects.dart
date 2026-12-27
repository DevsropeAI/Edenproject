import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/network/api_client.dart';
import 'customer_inspiration_home.dart' show HomePicture;

final publishedCatalogProvider = FutureProvider<Map<String, dynamic>>((
  ref,
) async {
  final response = await ref.watch(apiClientProvider).get('/website-projects');
  return Map<String, dynamic>.from(response.data as Map);
});
final publishedProjectsProvider = FutureProvider<List<Map<String, dynamic>>>((
  ref,
) async {
  final catalog = await ref.watch(publishedCatalogProvider.future);
  return (catalog['projects'] as List? ?? [])
      .map((p) => Map<String, dynamic>.from(p as Map))
      .toList();
});
String _photo(Map project) {
  final photos = project['photos'] as List? ?? [];
  return photos.isEmpty
      ? ''
      : '/api/website-projects/photo/${photos.first['id']}';
}

/// Ideas reuses the public project categories and published photos from admin.
class ProjectIdeasScreen extends ConsumerStatefulWidget {
  const ProjectIdeasScreen({super.key, this.categorySlug});
  final String? categorySlug;
  @override
  ConsumerState<ProjectIdeasScreen> createState() => _ProjectIdeasScreenState();
}

class _ProjectIdeasScreenState extends ConsumerState<ProjectIdeasScreen> {
  String query = '';
  String? subcategory;
  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: Colors.white,
    appBar: AppBar(
      title: const Text('Ideas'),
      backgroundColor: Colors.white,
      surfaceTintColor: Colors.transparent,
    ),
    body: ref
        .watch(publishedCatalogProvider)
        .when(
          loading: () => const Center(child: CircularProgressIndicator()),
          error: (_, _) => Center(
            child: TextButton(
              onPressed: () => ref.invalidate(publishedCatalogProvider),
              child: const Text('Could not load ideas. Retry'),
            ),
          ),
          data: (catalog) {
            final categories = (catalog['categories'] as List? ?? [])
                .whereType<Map>()
                .map((c) => Map<String, dynamic>.from(c))
                .toList();
            final projects = (catalog['projects'] as List? ?? [])
                .whereType<Map>()
                .map((p) => Map<String, dynamic>.from(p))
                .toList();
            final selected = categories
                .where((c) => c['slug'] == widget.categorySlug)
                .firstOrNull;
            if (widget.categorySlug != null && selected == null)
              return const Center(
                child: Text('This category is no longer available.'),
              );
            final children = categories
                .where(
                  (c) => selected != null && c['parentId'] == selected['id'],
                )
                .toList();
            bool belongs(Map p, Map category) =>
                p['category'] == category['slug'] ||
                p['typeSlug'] == category['slug'];
            final shown = projects
                .where(
                  (p) =>
                      selected != null &&
                      belongs(p, selected) &&
                      (subcategory == null || p['category'] == subcategory) &&
                      [
                        p['title'],
                        p['description'],
                        p['categoryName'],
                      ].join(' ').toLowerCase().contains(query.toLowerCase()),
                )
                .toList();
            final roots = categories
                .where(
                  (c) =>
                      c['parentId'] == null ||
                      !categories.any(
                        (parent) => parent['id'] == c['parentId'],
                      ),
                )
                .where(
                  (c) =>
                      c['name'].toString().toLowerCase().contains(
                        query.toLowerCase(),
                      ) ||
                      projects.any(
                        (p) =>
                            belongs(p, c) &&
                            [p['title'], p['categoryName']]
                                .join(' ')
                                .toLowerCase()
                                .contains(query.toLowerCase()),
                      ),
                )
                .toList();
            return RefreshIndicator(
              onRefresh: () async {
                ref.invalidate(publishedCatalogProvider);
                await ref.read(publishedCatalogProvider.future);
              },
              child: Center(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 1000),
                  child: CustomScrollView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    slivers: [
                      SliverPadding(
                        padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
                        sliver: SliverToBoxAdapter(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              TextField(
                                onChanged: (value) =>
                                    setState(() => query = value),
                                decoration: InputDecoration(
                                  hintText: selected == null
                                      ? 'Search rooms and project ideas'
                                      : 'Search this category',
                                  prefixIcon: const Icon(Icons.search),
                                  filled: true,
                                  fillColor: const Color(0xFFF4F6F2),
                                  border: OutlineInputBorder(
                                    borderRadius: BorderRadius.circular(10),
                                    borderSide: BorderSide.none,
                                  ),
                                ),
                              ),
                              const SizedBox(height: 24),
                              Text(
                                selected == null
                                    ? 'Browse photos by category'
                                    : selected['name'].toString(),
                                style: const TextStyle(
                                  fontSize: 22,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                              const SizedBox(height: 8),
                              Text(
                                selected == null
                                    ? 'Explore projects and all their photos, organised by room and style.'
                                    : '${shown.length} ${shown.length == 1 ? 'project' : 'projects'} · Swipe each project to see all photos',
                                style: const TextStyle(
                                  fontSize: 13,
                                  height: 1.5,
                                  color: Color(0xFF64705F),
                                ),
                              ),
                              if (children.isNotEmpty)
                                Padding(
                                  padding: const EdgeInsets.only(top: 18),
                                  child: Wrap(
                                    spacing: 8,
                                    runSpacing: 8,
                                    children: [
                                      ChoiceChip(
                                        label: const Text('All'),
                                        selected: subcategory == null,
                                        onSelected: (_) =>
                                            setState(() => subcategory = null),
                                      ),
                                      for (final child in children)
                                        ChoiceChip(
                                          label: Text(child['name'].toString()),
                                          selected:
                                              subcategory == child['slug'],
                                          onSelected: (_) => setState(
                                            () => subcategory = child['slug']
                                                .toString(),
                                          ),
                                        ),
                                    ],
                                  ),
                                ),
                            ],
                          ),
                        ),
                      ),
                      if (selected == null && roots.isNotEmpty)
                        SliverPadding(
                          padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
                          sliver: SliverLayoutBuilder(
                            builder: (_, constraints) => SliverGrid(
                              gridDelegate:
                                  SliverGridDelegateWithFixedCrossAxisCount(
                                    crossAxisCount:
                                        constraints.crossAxisExtent > 700
                                        ? 3
                                        : 2,
                                    crossAxisSpacing: 16,
                                    mainAxisSpacing: 20,
                                    childAspectRatio: .85,
                                  ),
                              delegate: SliverChildBuilderDelegate((
                                context,
                                i,
                              ) {
                                final category = roots[i];
                                final matching = projects
                                    .where((p) => belongs(p, category))
                                    .toList();
                                final url = category['hasImage'] == true
                                    ? '/api/website-projects/category-image/${category['id']}'
                                    : matching.isEmpty
                                    ? ''
                                    : _photo(matching.first);
                                return Card(
                                  color: Colors.white,
                                  elevation: 0,
                                  margin: EdgeInsets.zero,
                                  clipBehavior: Clip.antiAlias,
                                  shape: RoundedRectangleBorder(
                                    borderRadius: BorderRadius.circular(10),
                                    side: const BorderSide(
                                      color: Color(0xFFE2E7DE),
                                    ),
                                  ),
                                  child: InkWell(
                                    onTap: () => context.push(
                                      '/ideas/${category['slug']}',
                                    ),
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.stretch,
                                      children: [
                                        Expanded(
                                          child: HomePicture(
                                            url: url,
                                            label: category['name'].toString(),
                                          ),
                                        ),
                                        Padding(
                                          padding: const EdgeInsets.all(14),
                                          child: Text(
                                            category['name'].toString(),
                                            maxLines: 2,
                                            overflow: TextOverflow.ellipsis,
                                            textAlign: TextAlign.center,
                                            style: const TextStyle(
                                              fontSize: 16,
                                              fontWeight: FontWeight.w600,
                                            ),
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                );
                              }, childCount: roots.length),
                            ),
                          ),
                        )
                      else if (selected != null && shown.isNotEmpty)
                        SliverPadding(
                          padding: const EdgeInsets.symmetric(horizontal: 20),
                          sliver: SliverList(
                            delegate: SliverChildBuilderDelegate(
                              (_, i) => ProjectPost(
                                key: ValueKey(shown[i]['id']),
                                project: shown[i],
                              ),
                              childCount: shown.length,
                            ),
                          ),
                        )
                      else
                        SliverToBoxAdapter(
                          child: Padding(
                            padding: const EdgeInsets.all(28),
                            child: Text(
                              query.isNotEmpty
                                  ? 'No matching ideas.'
                                  : selected == null
                                  ? 'Categories will appear here when added by admin.'
                                  : 'No published projects in this category yet.',
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
              ),
            );
          },
        ),
  );
}

/// Lazily creates project posts; off-screen galleries do not start image loads.
class PublishedProjectFeedSliver extends ConsumerWidget {
  const PublishedProjectFeedSliver({super.key, this.query = ''});
  final String query;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final result = ref.watch(publishedProjectsProvider);
    final projects = (result.value ?? [])
        .where(
          (p) => [
            p['title'],
            p['description'],
            p['categoryName'],
            p['type'],
          ].join(' ').toLowerCase().contains(query.toLowerCase()),
        )
        .toList();
    if (projects.isNotEmpty)
      return SliverPadding(
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
        sliver: SliverList(
          delegate: SliverChildBuilderDelegate(
            (_, i) => ProjectPost(
              key: ValueKey(projects[i]['id']),
              project: projects[i],
            ),
            childCount: projects.length,
          ),
        ),
      );
    return SliverToBoxAdapter(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: result.isLoading
            ? const Center(child: CircularProgressIndicator())
            : result.hasError
            ? TextButton(
                onPressed: () => ref.invalidate(publishedCatalogProvider),
                child: const Text('Could not load projects. Retry'),
              )
            : Text(
                query.isEmpty
                    ? 'Published projects will appear here.'
                    : 'No matching projects.',
              ),
      ),
    );
  }
}

class ProjectPost extends StatelessWidget {
  const ProjectPost({
    super.key,
    required this.project,
    this.feedLayout = false,
  });
  final Map<String, dynamic> project;
  final bool feedLayout;
  @override
  Widget build(BuildContext context) => feedLayout
      ? Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Padding(
              padding: const EdgeInsets.all(16),
              child: Text(
                project['title'].toString(),
                style: const TextStyle(
                  fontSize: 19,
                  height: 1.3,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
            ProjectPhotoSlider(project: project, feedLayout: true),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
              child: InkWell(
                onTap: () => context.push('/projects/${project['id']}'),
                child: Padding(
                  padding: const EdgeInsets.symmetric(vertical: 8),
                  child: Text(
                    (project['categoryName'] ?? 'View project').toString(),
                    style: const TextStyle(fontSize: 14),
                  ),
                ),
              ),
            ),
            const SizedBox(
              height: 16,
              child: ColoredBox(color: Color(0xFFF1F2EF)),
            ),
          ],
        )
      : Padding(
          padding: const EdgeInsets.only(bottom: 28),
          child: Card(
            color: Colors.white,
            elevation: 0,
            margin: EdgeInsets.zero,
            clipBehavior: Clip.antiAlias,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(12),
              side: const BorderSide(color: Color(0xFFE4E8E1)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 18, 16, 14),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        project['title'].toString(),
                        style: const TextStyle(
                          fontSize: 20,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      if ((project['categoryName'] ?? '').toString().isNotEmpty)
                        Padding(
                          padding: const EdgeInsets.only(top: 5),
                          child: Text(
                            project['categoryName'].toString(),
                            style: const TextStyle(
                              fontSize: 13,
                              color: Color(0xFF667160),
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
                ProjectPhotoSlider(project: project),
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 4, 16, 14),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if ((project['description'] ?? '').toString().isNotEmpty)
                        Text(
                          project['description'].toString(),
                          maxLines: 3,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(height: 1.6, fontSize: 14),
                        ),
                      TextButton(
                        onPressed: () =>
                            context.push('/projects/${project['id']}'),
                        child: const Text('View project →'),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        );
}

class ProjectPhotoSlider extends StatefulWidget {
  const ProjectPhotoSlider({
    super.key,
    required this.project,
    this.feedLayout = false,
  });
  final Map<String, dynamic> project;
  final bool feedLayout;
  @override
  State<ProjectPhotoSlider> createState() => _ProjectPhotoSliderState();
}

class _ProjectPhotoSliderState extends State<ProjectPhotoSlider> {
  final controller = PageController();
  int index = 0;
  @override
  void dispose() {
    controller.dispose();
    super.dispose();
  }

  @override
  void didUpdateWidget(covariant ProjectPhotoSlider oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.project['id'] != widget.project['id'] ||
        (widget.project['photos'] as List? ?? []).length !=
            (oldWidget.project['photos'] as List? ?? []).length) {
      index = 0;
      if (controller.hasClients)
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (mounted && controller.hasClients) controller.jumpToPage(0);
        });
    }
  }

  @override
  Widget build(BuildContext context) {
    final photos = (widget.project['photos'] as List? ?? [])
        .whereType<Map>()
        .toList();
    if (photos.isEmpty)
      return const SizedBox(
        height: 160,
        child: Center(child: Text('Photos are not available.')),
      );
    final current = index.clamp(0, photos.length - 1);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        LayoutBuilder(
          builder: (_, c) => AspectRatio(
            aspectRatio: c.maxWidth > 650 ? 1.6 : .9,
            child: Stack(
              fit: StackFit.expand,
              children: [
                PageView.builder(
                  controller: controller,
                  itemCount: photos.length,
                  onPageChanged: (value) => setState(() => index = value),
                  itemBuilder: (_, i) => Semantics(
                    label: 'Photo ${i + 1} of ${photos.length}',
                    child: HomePicture(
                      url: '/api/website-projects/photo/${photos[i]['id']}',
                      label: (photos[i]['title'] ?? widget.project['title'])
                          .toString(),
                    ),
                  ),
                ),
                Positioned(
                  top: 12,
                  right: 12,
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 7,
                    ),
                    decoration: BoxDecoration(
                      color: Colors.black.withValues(alpha: .60),
                      borderRadius: BorderRadius.circular(22),
                    ),
                    child: Text(
                      '${current + 1}/${photos.length}',
                      style: const TextStyle(
                        color: Colors.white,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ),
                if (photos.length > 1 && !widget.feedLayout) ...[
                  Positioned(
                    left: 8,
                    top: 0,
                    bottom: 0,
                    child: Center(
                      child: IconButton.filledTonal(
                        tooltip: 'Previous photo',
                        onPressed: current > 0
                            ? () => controller.previousPage(
                                duration: const Duration(milliseconds: 250),
                                curve: Curves.easeOut,
                              )
                            : null,
                        icon: const Icon(Icons.chevron_left),
                      ),
                    ),
                  ),
                  Positioned(
                    right: 8,
                    top: 0,
                    bottom: 0,
                    child: Center(
                      child: IconButton.filledTonal(
                        tooltip: 'Next photo',
                        onPressed: current < photos.length - 1
                            ? () => controller.nextPage(
                                duration: const Duration(milliseconds: 250),
                                curve: Curves.easeOut,
                              )
                            : null,
                        icon: const Icon(Icons.chevron_right),
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
        if (photos.length > 1)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 14),
            child: Wrap(
              alignment: WrapAlignment.center,
              spacing: 6,
              runSpacing: 6,
              children: [
                for (var i = 0; i < photos.length; i++)
                  Semantics(
                    label: 'Go to photo ${i + 1}',
                    selected: i == current,
                    button: true,
                    child: GestureDetector(
                      onTap: () => controller.animateToPage(
                        i,
                        duration: const Duration(milliseconds: 250),
                        curve: Curves.easeOut,
                      ),
                      child: Padding(
                        padding: const EdgeInsets.all(5),
                        child: Container(
                          width: 6,
                          height: 6,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            color: i == current
                                ? const Color(0xFF263B22)
                                : const Color(0xFFCDD4C8),
                          ),
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          ),
        if ((photos[current]['title'] ?? '').toString().isNotEmpty)
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 10),
            child: Text(
              photos[current]['title'].toString(),
              style: const TextStyle(fontSize: 13, color: Color(0xFF5C6758)),
            ),
          ),
      ],
    );
  }
}

class ProjectPhotoCard extends StatelessWidget {
  const ProjectPhotoCard({super.key, required this.project});
  final Map<String, dynamic> project;
  @override
  Widget build(BuildContext context) => Card(
    margin: EdgeInsets.zero,
    clipBehavior: Clip.antiAlias,
    child: InkWell(
      onTap: () => context.push('/projects/${project['id']}'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Expanded(
            child: HomePicture(
              url: _photo(project),
              label: project['title'].toString(),
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  project['title'].toString(),
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                if ((project['categoryName'] ?? '').toString().isNotEmpty)
                  Text(
                    project['categoryName'].toString(),
                    style: const TextStyle(
                      fontSize: 12,
                      color: Color(0xFF626C62),
                    ),
                  ),
              ],
            ),
          ),
        ],
      ),
    ),
  );
}

class PublishedProjectsScreen extends ConsumerWidget {
  const PublishedProjectsScreen({super.key, this.slug});
  final String? slug;
  @override
  Widget build(BuildContext context, WidgetRef ref) => Scaffold(
    backgroundColor: Colors.white,
    appBar: AppBar(
      title: const Text('Projects'),
      backgroundColor: Colors.white,
      surfaceTintColor: Colors.transparent,
    ),
    body: ref
        .watch(publishedProjectsProvider)
        .when(
          loading: () => const Center(child: CircularProgressIndicator()),
          error: (_, _) => Center(
            child: TextButton(
              onPressed: () => ref.invalidate(publishedProjectsProvider),
              child: const Text('Could not load projects. Retry'),
            ),
          ),
          data: (projects) {
            final selected = projects.where((p) => p['id'] == slug).firstOrNull;
            if (slug != null && selected == null)
              return const Center(
                child: Text('This project is no longer published.'),
              );
            return Center(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 1100),
                child: selected == null
                    ? projects.isEmpty
                          ? const Center(
                              child: Text('No projects published yet.'),
                            )
                          : LayoutBuilder(
                              builder: (_, c) => GridView.builder(
                                padding: const EdgeInsets.all(20),
                                gridDelegate:
                                    SliverGridDelegateWithFixedCrossAxisCount(
                                      crossAxisCount: c.maxWidth > 800 ? 3 : 2,
                                      crossAxisSpacing: 14,
                                      mainAxisSpacing: 14,
                                      childAspectRatio: .7,
                                    ),
                                itemCount: projects.length,
                                itemBuilder: (_, i) =>
                                    ProjectPhotoCard(project: projects[i]),
                              ),
                            )
                    : ProjectDetailsGallery(project: selected),
              ),
            );
          },
        ),
  );
}

/// The slider stays at the top; full-width, uncropped photos follow below it.
class ProjectDetailsGallery extends StatelessWidget {
  const ProjectDetailsGallery({super.key, required this.project});
  final Map<String, dynamic> project;
  @override
  Widget build(BuildContext context) {
    final photos = (project['photos'] as List? ?? [])
        .whereType<Map>()
        .map((p) => Map<String, dynamic>.from(p))
        .toList();
    return ListView.builder(
      key: PageStorageKey('project-gallery-${project['id']}'),
      padding: const EdgeInsets.all(20),
      itemCount: photos.length + 2,
      itemBuilder: (context, index) {
        if (index == 0)
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                project['title'].toString(),
                style: const TextStyle(
                  fontSize: 24,
                  fontWeight: FontWeight.w700,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                (project['description'] ?? '').toString(),
                style: const TextStyle(height: 1.6),
              ),
              const SizedBox(height: 20),
              ProjectPhotoSlider(project: project),
              const SizedBox(height: 28),
              Text(
                'All photos (${photos.length})',
                style: const TextStyle(
                  fontSize: 20,
                  fontWeight: FontWeight.w700,
                ),
              ),
              const SizedBox(height: 8),
              const Text(
                'Scroll to see every picture. Tap a photo to open the full-screen view and zoom.',
                style: TextStyle(
                  fontSize: 13,
                  height: 1.6,
                  color: Color(0xFF65705E),
                ),
              ),
              const SizedBox(height: 20),
            ],
          );
        if (index == photos.length + 1)
          return Padding(
            padding: const EdgeInsets.only(top: 8, bottom: 16),
            child: FilledButton(
              onPressed: () => context.push('/service-search'),
              child: const Text('Find a service for your project'),
            ),
          );
        final photoIndex = index - 1, photo = photos[index - 1];
        final title = (photo['title'] ?? '').toString();
        return Padding(
          padding: const EdgeInsets.only(bottom: 28),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Material(
                color: const Color(0xFFF5F6F3),
                clipBehavior: Clip.antiAlias,
                borderRadius: BorderRadius.circular(12),
                child: InkWell(
                  key: ValueKey('open-project-photo-$photoIndex'),
                  onTap: () => Navigator.of(context).push(
                    MaterialPageRoute<void>(
                      fullscreenDialog: true,
                      builder: (_) => ProjectPhotoCanvas(
                        photos: photos,
                        initialIndex: photoIndex,
                        projectTitle: project['title'].toString(),
                      ),
                    ),
                  ),
                  child: Semantics(
                    button: true,
                    label: 'Open photo ${photoIndex + 1} of ${photos.length}',
                    child: SizedBox(
                      width: double.infinity,
                      child: HomePicture(
                        url: '/api/website-projects/photo/${photo['id']}',
                        label: title.isEmpty
                            ? 'Project photo ${photoIndex + 1}'
                            : title,
                        fit: BoxFit.fitWidth,
                      ),
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 10),
              Text(
                'Photo ${photoIndex + 1} of ${photos.length}',
                style: const TextStyle(fontSize: 11, color: Color(0xFF7C8776)),
              ),
              if (title.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.only(top: 6),
                  child: SelectableText(
                    title,
                    style: const TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w600,
                      height: 1.5,
                    ),
                  ),
                ),
              if ((photo['description'] ?? '').toString().isNotEmpty)
                Padding(
                  padding: const EdgeInsets.only(top: 6),
                  child: SelectableText(
                    photo['description'].toString(),
                    style: const TextStyle(fontSize: 13, height: 1.6),
                  ),
                ),
            ],
          ),
        );
      },
    );
  }
}

/// Full-screen canvas preserves the entire image and supports pinch/wheel zoom.
class ProjectPhotoCanvas extends StatefulWidget {
  const ProjectPhotoCanvas({
    super.key,
    required this.photos,
    required this.initialIndex,
    required this.projectTitle,
  });
  final List<Map<String, dynamic>> photos;
  final int initialIndex;
  final String projectTitle;
  @override
  State<ProjectPhotoCanvas> createState() => _ProjectPhotoCanvasState();
}

class _ProjectPhotoCanvasState extends State<ProjectPhotoCanvas> {
  final transform = TransformationController();
  late int index;
  @override
  void initState() {
    super.initState();
    index = widget.initialIndex;
  }

  @override
  void dispose() {
    transform.dispose();
    super.dispose();
  }

  void move(int offset) {
    final next = index + offset;
    if (next < 0 || next >= widget.photos.length) return;
    setState(() {
      index = next;
      transform.value = Matrix4.identity();
    });
  }

  @override
  Widget build(BuildContext context) {
    final photo = widget.photos[index];
    return Theme(
      data: ThemeData(
        brightness: Brightness.dark,
        fontFamily: 'NunitoSans',
        colorScheme: const ColorScheme.dark(surface: Color(0xFF151715)),
      ),
      child: Scaffold(
        backgroundColor: const Color(0xFF101210),
        appBar: AppBar(
          backgroundColor: const Color(0xFF101210),
          foregroundColor: Colors.white,
          leading: IconButton(
            tooltip: 'Close photo',
            onPressed: () => Navigator.of(context).pop(),
            icon: const Icon(Icons.close),
          ),
          title: Text(
            'Photo ${index + 1} of ${widget.photos.length}',
            style: const TextStyle(fontSize: 16),
          ),
          actions: [
            IconButton(
              tooltip: 'Reset zoom',
              onPressed: () => transform.value = Matrix4.identity(),
              icon: const Icon(Icons.fit_screen),
            ),
          ],
        ),
        body: SafeArea(
          child: Column(
            children: [
              Expanded(
                child: LayoutBuilder(
                  builder: (_, constraints) => InteractiveViewer(
                    transformationController: transform,
                    minScale: 1,
                    maxScale: 5,
                    trackpadScrollCausesScale: true,
                    child: SizedBox(
                      width: constraints.maxWidth,
                      height: constraints.maxHeight,
                      child: HomePicture(
                        key: ValueKey(photo['id']),
                        url: '/api/website-projects/photo/${photo['id']}',
                        label: (photo['title'] ?? widget.projectTitle)
                            .toString(),
                        fit: BoxFit.contain,
                      ),
                    ),
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
                child: Text(
                  (photo['title'] ?? '').toString().isEmpty
                      ? widget.projectTitle
                      : photo['title'].toString(),
                  textAlign: TextAlign.center,
                  maxLines: 3,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 14, color: Colors.white),
                ),
              ),
              const Padding(
                padding: EdgeInsets.symmetric(horizontal: 16, vertical: 6),
                child: Text(
                  'Pinch or scroll to zoom · Drag to move',
                  style: TextStyle(fontSize: 11, color: Color(0xFFADB6A8)),
                ),
              ),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  TextButton.icon(
                    onPressed: index > 0 ? () => move(-1) : null,
                    icon: const Icon(Icons.chevron_left),
                    label: const Text('Previous'),
                  ),
                  TextButton.icon(
                    onPressed: index < widget.photos.length - 1
                        ? () => move(1)
                        : null,
                    icon: const Icon(Icons.chevron_right),
                    label: const Text('Next'),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}
