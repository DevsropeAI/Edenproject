import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/network/api_client.dart';
import 'customer_feed.dart' show customerFeedTheme;
import 'customer_inspiration_home.dart' show HomePicture, HomeSaveButton;
import 'contractor_public_profile.dart' show publishedContractorProfileProvider;

final customerProjectFeedProvider = FutureProvider<Map<String, dynamic>>((
  ref,
) async {
  final response = await ref
      .watch(apiClientProvider)
      .get('/home-content/project-feed');
  return Map<String, dynamic>.from(response.data as Map);
});

final customerFeaturedProjectProvider = FutureProvider.autoDispose
    .family<Map<String, dynamic>, int>((ref, id) async {
      final response = await ref
          .watch(apiClientProvider)
          .get('/home-content/$id');
      return Map<String, dynamic>.from(response.data as Map);
    });

class CustomerFeaturedProject extends ConsumerStatefulWidget {
  const CustomerFeaturedProject({
    super.key,
    required this.postId,
    this.photoId,
  });
  final int postId;
  final String? photoId;
  @override
  ConsumerState<CustomerFeaturedProject> createState() =>
      _CustomerFeaturedProjectState();
}

class _CustomerFeaturedProjectState
    extends ConsumerState<CustomerFeaturedProject> {
  PageController? _controller;
  int _index = 0;
  @override
  void dispose() {
    _controller?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final provider = customerFeaturedProjectProvider(widget.postId);
    final result = ref.watch(provider);
    final post = result.value;
    final project = post?['project'] as Map? ?? {};
    final photos = (project['photos'] as List? ?? []).whereType<Map>().toList();
    final owner = project['contractor'] as Map? ?? {};
    final slug = owner['slug']?.toString() ?? '';
    final profile = slug.isEmpty
        ? null
        : ref.watch(publishedContractorProfileProvider(slug)).value;
    final reviews = (profile?['reviews'] as List? ?? [])
        .whereType<Map>()
        .map((row) => row['rating'])
        .whereType<num>()
        .toList();
    ImageProvider? logo;
    final encodedLogo = profile?['logo'];
    if (encodedLogo is String && encodedLogo.isNotEmpty) {
      try {
        logo = MemoryImage(base64Decode(encodedLogo));
      } catch (_) {
        /* Use the business icon if the logo is unavailable. */
      }
    }
    if (_controller == null && photos.isNotEmpty) {
      _index = photos.indexWhere((photo) => photo['id'] == widget.photoId);
      if (_index < 0) _index = 0;
      _controller = PageController(initialPage: _index);
    }
    final current = photos.isEmpty ? 0 : _index.clamp(0, photos.length - 1);
    void openProfile() =>
        context.push('/pros/profile/${Uri.encodeComponent(slug)}');
    return Theme(
      data: customerFeedTheme(),
      child: Scaffold(
        appBar: AppBar(
          title: Text(
            project['name']?.toString() ?? 'Project photos',
            style: const TextStyle(fontSize: 17),
          ),
          actions: [
            if (project.isNotEmpty)
              IconButton(
                tooltip: 'Copy project link',
                icon: const Icon(Icons.link),
                onPressed: () async {
                  const site = String.fromEnvironment(
                    'QC_PUBLIC_WEBSITE_URL',
                    defaultValue: 'https://qualitycopilot.ca',
                  );
                  final url = Uri.parse(site).resolve(
                    '/${Uri.encodeComponent(slug)}/projects/${project['id']}',
                  );
                  try {
                    await Clipboard.setData(
                      ClipboardData(text: url.toString()),
                    );
                    if (context.mounted)
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(content: Text('Project link copied.')),
                      );
                  } catch (_) {
                    if (context.mounted)
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(
                          content: Text('Could not copy the link.'),
                        ),
                      );
                  }
                },
              ),
          ],
        ),
        body: result.isLoading
            ? const Center(child: CircularProgressIndicator())
            : photos.isEmpty
            ? Center(
                child: TextButton(
                  onPressed: () => ref.invalidate(provider),
                  child: const Text('This project is unavailable. Retry'),
                ),
              )
            : Column(
                children: [
                  Expanded(
                    child: Stack(
                      children: [
                        PageView.builder(
                          controller: _controller,
                          itemCount: photos.length,
                          onPageChanged: (index) =>
                              setState(() => _index = index),
                          itemBuilder: (_, index) => InteractiveViewer(
                            minScale: 1,
                            maxScale: 5,
                            child: SizedBox.expand(
                              child: HomePicture(
                                url: photos[index]['url'].toString(),
                                label:
                                    photos[index]['caption']?.toString() ?? '',
                                fit: BoxFit.contain,
                              ),
                            ),
                          ),
                        ),
                        Positioned(
                          right: 16,
                          top: 12,
                          child: DecoratedBox(
                            decoration: BoxDecoration(
                              color: Colors.black54,
                              borderRadius: BorderRadius.circular(20),
                            ),
                            child: Padding(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 12,
                                vertical: 6,
                              ),
                              child: Text(
                                '${current + 1}/${photos.length}',
                                style: const TextStyle(color: Colors.white),
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                  SafeArea(
                    top: false,
                    child: Padding(
                      padding: const EdgeInsets.fromLTRB(12, 8, 12, 12),
                      child: Row(
                        children: [
                          Expanded(
                            child: InkWell(
                              onTap: openProfile,
                              child: Padding(
                                padding: const EdgeInsets.symmetric(
                                  vertical: 8,
                                ),
                                child: Row(
                                  children: [
                                    CircleAvatar(
                                      radius: 19,
                                      backgroundImage: logo,
                                      backgroundColor: const Color(0xFFF0F3ED),
                                      child: logo == null
                                          ? const Icon(
                                              Icons.business_outlined,
                                              size: 21,
                                            )
                                          : null,
                                    ),
                                    const SizedBox(width: 9),
                                    Expanded(
                                      child: Text(
                                        owner['name']?.toString() ??
                                            'View professional',
                                        maxLines: 2,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(
                                          fontSize: 13,
                                          fontWeight: FontWeight.w700,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ),
                          IconButton(
                            tooltip: 'Project details and all photos',
                            icon: const Icon(Icons.grid_view),
                            onPressed: () => showModalBottomSheet<void>(
                              context: context,
                              isScrollControlled: true,
                              showDragHandle: true,
                              backgroundColor: Colors.white,
                              builder: (sheetContext) => DraggableScrollableSheet(
                                expand: false,
                                initialChildSize: .8,
                                minChildSize: .35,
                                maxChildSize: .95,
                                builder: (_, scroll) => ListView(
                                  controller: scroll,
                                  padding: const EdgeInsets.all(16),
                                  children: [
                                    TextButton(
                                      onPressed: () {
                                        Navigator.pop(sheetContext);
                                        openProfile();
                                      },
                                      child: Text(
                                        'Visit profile · ${owner['name']}',
                                      ),
                                    ),
                                    if ((owner['category']?.toString() ?? '')
                                        .isNotEmpty)
                                      Text(owner['category'].toString()),
                                    if (reviews.isNotEmpty)
                                      Text(
                                        '★ ${(reviews.reduce((a, b) => a + b) / reviews.length).toStringAsFixed(1)} · ${reviews.length} reviews',
                                      ),
                                    const SizedBox(height: 16),
                                    Text(
                                      project['name'].toString(),
                                      style: const TextStyle(
                                        fontSize: 19,
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                    if ((project['description']?.toString() ??
                                            '')
                                        .isNotEmpty)
                                      Text(project['description'].toString()),
                                    const SizedBox(height: 20),
                                    Text(
                                      'All ${photos.length} project photos',
                                      style: const TextStyle(
                                        fontSize: 17,
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                    const SizedBox(height: 12),
                                    GridView.builder(
                                      shrinkWrap: true,
                                      physics:
                                          const NeverScrollableScrollPhysics(),
                                      itemCount: photos.length,
                                      gridDelegate:
                                          const SliverGridDelegateWithFixedCrossAxisCount(
                                            crossAxisCount: 3,
                                            crossAxisSpacing: 6,
                                            mainAxisSpacing: 6,
                                          ),
                                      itemBuilder: (_, index) => InkWell(
                                        onTap: () {
                                          Navigator.pop(sheetContext);
                                          _controller!.jumpToPage(index);
                                        },
                                        child: HomePicture(
                                          url: photos[index]['url'].toString(),
                                          label:
                                              photos[index]['caption']
                                                  ?.toString() ??
                                              'Project photo',
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ),
                          HomeSaveButton(
                            key: ValueKey(photos[current]['id']),
                            contentId: widget.postId,
                            mediaId: photos[current]['id'].toString(),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
      ),
    );
  }
}
