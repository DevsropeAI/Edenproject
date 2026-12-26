import 'dart:async';

import 'qc_ideas_collections.dart';
import 'qc_profile_reviews.dart';
import 'qc_message_dialog.dart';
import 'qc_pros_results.dart';
import 'qc_find_pros.dart';

import 'dart:convert';

import 'package:flutter/material.dart';

import 'qc_profile_video.dart';
import 'qc_media_viewer.dart';

import 'package:flutter/services.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../../core/config/app_config.dart';
import '../../../../core/network/api_client.dart';
import '../../../auth/providers/auth_provider.dart';

final contractorPublicProfileProvider =
    FutureProvider.autoDispose<Map<String, dynamic>?>((ref) async {
      ref.watch(activeAccountIdProvider);
      final response = await ref
          .watch(apiClientProvider)
          .get('/contractor-public-profile');
      final profile = response.data['profile'];
      if (profile is! Map) return null;
      final result = Map<String, dynamic>.from(profile);
      try {
        final materials = await ref
            .read(apiClientProvider)
            .get(
              '/materials?supplier=${Uri.encodeComponent(result['slug'].toString())}',
            );
        result['materials'] = materials.data['materials'];
      } catch (_) {
        result['materialsUnavailable'] = true;
      }
      return result;
    });

class ContractorPublicProfile extends ConsumerWidget {
  const ContractorPublicProfile({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => ref
      .watch(contractorPublicProfileProvider)
      .when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (_, _) => Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Text('Your profile could not be loaded.'),
              TextButton(
                onPressed: () =>
                    ref.invalidate(contractorPublicProfileProvider),
                child: const Text('Retry'),
              ),
            ],
          ),
        ),
        data: (profile) => profile == null
            ? const Center(
                child: Padding(
                  padding: EdgeInsets.all(24),
                  child: Text(
                    'Your public profile has not been published yet. Once your administrator publishes it, it will appear here.',
                    textAlign: TextAlign.center,
                  ),
                ),
              )
            : _ProfilePage(profile: profile),
      );
}

final qcPublishedProfileProvider = FutureProvider.autoDispose
    .family<Map<String, dynamic>?, String>((ref, slug) async {
      final api = ref.watch(apiClientProvider);
      final response = await api.get(
        '/public-contractors/${Uri.encodeComponent(slug)}',
      );

      final raw = response.data;
      if (raw is! Map) return null;

      final value = raw['profile'] is Map ? raw['profile'] : raw;
      if (value is! Map || value['slug'] == null) return null;

      final result = Map<String, dynamic>.from(value);

      try {
        final materials = await api.get(
          '/materials?supplier=${Uri.encodeComponent(slug)}',
        );
        if (materials.data is Map) {
          result['materials'] = materials.data['materials'];
        }
      } catch (_) {
        result['materialsUnavailable'] = true;
      }

      return result;
    });

class QcPublishedProfileScreen extends ConsumerWidget {
  const QcPublishedProfileScreen({super.key, required this.slug});
  final String slug;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final data = ref.watch(qcPublishedProfileProvider(slug));
    return Scaffold(
      backgroundColor: Colors.white,
      appBar: AppBar(
        backgroundColor: Colors.white,
        foregroundColor: Colors.black,
        title: const Text(
          'Professional profile',
          style: TextStyle(fontSize: 18),
        ),
      ),
      body: data.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (_, _) => Center(
          child: TextButton(
            onPressed: () => ref.invalidate(qcPublishedProfileProvider(slug)),
            child: const Text('Retry loading profile'),
          ),
        ),
        data: (profile) => profile == null
            ? const Center(child: Text('This profile is unavailable.'))
            : _ProfilePage(profile: profile, isOwner: false),
      ),
    );
  }
}

const _ink = Color(0xFF16171F);
const _muted = Color(0xFF646B64);
const _soft = Color(0xFFEAF4D9);
const _forest = Color(0xFF203B16);
const _line = Color(0xFFE6E9E3);
List<String> _strings(dynamic value) =>
    value is List ? value.whereType<String>().toList() : [];
List<Map> _records(dynamic value) =>
    value is List ? value.whereType<Map>().toList() : [];
String _text(dynamic value) => value is String ? value : '';

class _ProfilePage extends StatefulWidget {
  const _ProfilePage({required this.profile, this.isOwner = true});
  final bool isOwner;
  final Map<String, dynamic> profile;
  @override
  State<_ProfilePage> createState() => _ProfilePageState();
}

class _ProfileCollectionTabs extends StatefulWidget {
  const _ProfileCollectionTabs({required this.lists, required this.preview});

  final List<Map> lists;
  final Widget Function(Map) preview;

  @override
  State<_ProfileCollectionTabs> createState() => _ProfileCollectionTabsState();
}

class _ProfileCollectionTabsState extends State<_ProfileCollectionTabs> {
  String query = '';
  bool searching = false;
  final controller = TextEditingController();

  String name(Map item) => item['name']?.toString() ?? '';

  @override
  void dispose() {
    controller.dispose();
    super.dispose();
  }

  void select(Map item) {
    FocusScope.of(context).unfocus();
    controller.clear();
    setState(() {
      query = '';
      searching = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    final lists = widget.lists;
    if (lists.isEmpty) return const SizedBox.shrink();

    final matches = lists
        .where(
          (item) =>
              name(item).toLowerCase().contains(query.trim().toLowerCase()),
        )
        .toList();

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
            suffixIcon: searching
                ? IconButton(
                    icon: const Icon(Icons.close),
                    onPressed: () {
                      controller.clear();
                      FocusScope.of(context).unfocus();
                      setState(() {
                        searching = false;
                        query = '';
                      });
                    },
                  )
                : null,
            filled: true,
            fillColor: const Color(0xfff5f5f5),
            isDense: true,
            contentPadding: const EdgeInsets.symmetric(
              horizontal: 15,
              vertical: 12,
            ),
            border: OutlineInputBorder(
              borderRadius: BorderRadius.circular(28),
              borderSide: BorderSide.none,
            ),
          ),
        ),
        if (searching)
          Container(
            constraints: const BoxConstraints(maxHeight: 240),
            margin: const EdgeInsets.only(top: 6),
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
                      leading: const Icon(Icons.collections_outlined),
                      title: Text(name(matches[index])),
                      trailing: const Icon(Icons.chevron_right),
                      onTap: () => select(matches[index]),
                    ),
                  ),
          ),
        const SizedBox(height: 24),
        const Text(
          'Ideas for you',
          style: TextStyle(
            fontSize: 20,
            fontWeight: FontWeight.w600,
            color: Color(0xff222222),
          ),
        ),
        const SizedBox(height: 18),
        for (final item in lists)
          Padding(
            padding: const EdgeInsets.only(bottom: 22),
            child: widget.preview(item),
          ),
      ],
    );
  }
}

class _ProfilePageState extends State<_ProfilePage> {
  final _keys = <String, GlobalKey>{};
  String _qcActiveSection = 'projects';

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

    if (target is! RenderBox ||
        viewport is! RenderBox ||
        !target.hasSize ||
        !viewport.hasSize)
      return;

    final position = _qcScrollController.position;
    final targetTop = target.localToGlobal(Offset.zero).dy;
    final viewportTop = viewport.localToGlobal(Offset.zero).dy;

    final destination = (position.pixels + targetTop - viewportTop - 61)
        .clamp(0.0, position.maxScrollExtent)
        .toDouble();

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

  bool _expanded = false;
  bool? _qcTabSelection;
  int _qcProjectLimit = 6;
  int _qcVideoLimit = 6;
  bool _tagsExpanded = false;
  bool _materialSearchOpened = false;
  String _materialQuery = '';
  Map<String, dynamic> get p => widget.profile;
  String get name => _text(p['businessName']);
  String _media(String id) =>
      '${AppConfig.apiBaseUrl.replaceAll(RegExp(r'/+$'), '')}/public-contractors/${Uri.encodeComponent(_text(p['slug']))}/media/${Uri.encodeComponent(id)}';

  List<String> _linkedVideos(Map project) => [
    for (final id in _strings(project['youtubeIds']))
      if (RegExp(r'^[A-Za-z0-9_-]{11}$').hasMatch(id))
        'https://www.youtube.com/watch?v=$id',
    for (final value in _strings(project['driveVideoUrls']))
      if (Uri.tryParse(value)?.scheme == 'https' &&
          Uri.tryParse(value)?.host == 'drive.google.com')
        value,
  ];

  String _videoUrl(String value) =>
      value.startsWith('https://') ? value : _media(value);

  Future<void> _open(String value) async {
    final uri = Uri.tryParse(value);
    if (uri == null || !['https', 'http', 'tel'].contains(uri.scheme)) return;
    try {
      if (await launchUrl(uri, mode: LaunchMode.externalApplication)) return;
    } catch (_) {}
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Unable to open this link.')),
      );
    }
  }

  Widget _image(String id, {BoxFit fit = BoxFit.cover}) => Image.network(
    _media(id),
    fit: fit,
    width: double.infinity,
    errorBuilder: (_, _, _) => const ColoredBox(
      color: _soft,
      child: Center(child: Icon(Icons.image_outlined, color: _forest)),
    ),
  );

  Widget _section(String id, String title, List<Widget> children) => Container(
    key: _keys.putIfAbsent(id, GlobalKey.new),
    width: double.infinity,
    padding: const EdgeInsets.symmetric(vertical: 20),
    decoration: const BoxDecoration(
      border: Border(bottom: BorderSide(color: Color(0xFFF1F1F1), width: 12)),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (title.isNotEmpty) ...[
          Text(
            title,
            style: const TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.w600,
              letterSpacing: 0,
            ),
          ),
          const SizedBox(height: 12),
        ],
        ...children,
      ],
    ),
  );

  String _websitePath(String path) {
    const site = String.fromEnvironment(
      'EDEN_WEBSITE_URL',
      defaultValue: 'https://qualitycopilot.ca',
    );
    return '${site.replaceAll(RegExp(r'/+$'), '')}$path';
  }

  Widget _materialCards(List<Map> materials) {
    final brands = <String, List<Map>>{};
    for (final material in materials) {
      final brand = _text(material['brand']).trim();
      if (brand.isEmpty) continue;
      brands.putIfAbsent(brand.toLowerCase(), () => []).add(material);
    }

    final query = _materialQuery.trim().toLowerCase();
    final matches =
        brands.entries
            .where(
              (entry) =>
                  entry.key.contains(query) ||
                  entry.value.any(
                    (item) =>
                        _text(item['name']).toLowerCase().contains(query) ||
                        _text(item['category']).toLowerCase().contains(query),
                  ),
            )
            .toList()
          ..sort((a, b) => a.key.compareTo(b.key));

    final seen = <String>{};
    final preview = materials
        .where((item) {
          final image = _text(item['imageUrl']);
          return image.startsWith('/api/service-images/') && seen.add(image);
        })
        .take(4)
        .toList();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        TextField(
          onTap: () => setState(() => _materialSearchOpened = true),
          onChanged: (value) => setState(() {
            _materialQuery = value;
            _materialSearchOpened = true;
          }),
          decoration: InputDecoration(
            hintText: 'Search brands or materials',
            prefixIcon: const Icon(Icons.search),
            suffixIcon: IconButton(
              tooltip: 'Toggle brands',
              onPressed: () => setState(() {
                _materialSearchOpened = !_materialSearchOpened;
              }),
              icon: Icon(
                _materialSearchOpened
                    ? Icons.keyboard_arrow_up
                    : Icons.keyboard_arrow_down,
              ),
            ),
            filled: true,
            fillColor: const Color(0xFFF4F5F3),
            border: OutlineInputBorder(
              borderRadius: BorderRadius.circular(28),
              borderSide: BorderSide.none,
            ),
          ),
        ),
        const SizedBox(height: 12),
        if (_materialSearchOpened)
          Container(
            constraints: const BoxConstraints(maxHeight: 280),
            decoration: BoxDecoration(
              border: Border.all(color: _line),
              borderRadius: BorderRadius.circular(12),
            ),
            child: matches.isEmpty
                ? const Padding(
                    padding: EdgeInsets.all(16),
                    child: Text('No matching brands.'),
                  )
                : ListView.separated(
                    shrinkWrap: true,
                    padding: EdgeInsets.zero,
                    itemCount: matches.length,
                    separatorBuilder: (_, _) => const Divider(height: 1),
                    itemBuilder: (context, index) {
                      final entry = matches[index];
                      final brand = _text(entry.value.first['brand']);
                      return ListTile(
                        dense: true,
                        title: Text(brand),
                        subtitle: Text('${entry.value.length} Materials'),
                        trailing: const Icon(Icons.chevron_right),
                        onTap: () => _open(
                          _websitePath(
                            '/shop?brand=${Uri.encodeComponent(brand)}&supplier=${Uri.encodeComponent(_text(p['slug']))}',
                          ),
                        ),
                      );
                    },
                  ),
          )
        else if (preview.isNotEmpty)
          ClipRRect(
            borderRadius: BorderRadius.circular(14),
            child: Row(
              children: [
                for (final material in preview)
                  Expanded(
                    child: Padding(
                      padding: const EdgeInsets.only(right: 2),
                      child: InkWell(
                        onTap: () => _open(
                          _websitePath(
                            '/shop/${Uri.encodeComponent(_text(material['id']))}',
                          ),
                        ),
                        child: AspectRatio(
                          aspectRatio: .65,
                          child: Image.network(
                            Uri.parse(AppConfig.apiBaseUrl)
                                .resolve(_text(material['imageUrl']))
                                .toString(),
                            fit: BoxFit.cover,
                            errorBuilder: (_, _, _) => const ColoredBox(
                              color: _soft,
                              child: Icon(Icons.image_outlined),
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          ),
      ],
    );
  }

  Widget _collectionTabs(List<Map> lists) {
    return QcIdeasCollections(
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
    );
  }

  Widget _detail(String title, String value, {String? url}) => Padding(
    padding: const EdgeInsets.only(bottom: 18),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          title,
          style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700),
        ),
        const SizedBox(height: 3),
        if (url == null)
          Text(value, style: const TextStyle(color: _muted))
        else
          InkWell(
            onTap: () => _open(url),
            child: Text(value, style: const TextStyle(color: _forest)),
          ),
      ],
    ),
  );

  Future<void> _gallery(
    String title,
    List<String> images,
    List<String> videos,
  ) async {
    if (images.isEmpty && videos.isEmpty) return;

    await showDialog<void>(
      context: context,
      builder: (context) => QcMediaViewer(
        title: title,
        images: images.map(_media).toList(),
        videos: videos.map(_videoUrl).toList(),
      ),
    );
  }

  Future<void> _projectGallery(
    String title,
    List<String> images,
    List<String> videos, {
    Map<String, dynamic> photoTitles = const {},
  }) async {
    await showDialog<void>(
      context: context,
      builder: (dialogContext) => Dialog.fullscreen(
        backgroundColor: Colors.white,
        child: SafeArea(
          child: Column(
            children: [
              AppBar(
                title: Text(title),
                backgroundColor: Colors.white,
                foregroundColor: const Color(0xff222222),
                automaticallyImplyLeading: false,
                actions: [
                  CloseButton(onPressed: () => Navigator.pop(dialogContext)),
                ],
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
                child: Align(
                  alignment: Alignment.centerLeft,
                  child: Text(
                    '${images.length} ${images.length == 1 ? "photo" : "photos"}',
                    style: const TextStyle(
                      color: Color(0xff777777),
                      fontSize: 14,
                    ),
                  ),
                ),
              ),
              Expanded(
                child: LayoutBuilder(
                  builder: (context, constraints) {
                    final mobile = constraints.maxWidth <= 640;

                    final gap = mobile ? 10.0 : 14.0;

                    return GridView.builder(
                      padding: const EdgeInsets.all(16),
                      gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                        crossAxisCount: mobile ? 2 : 3,
                        mainAxisSpacing: gap,
                        crossAxisSpacing: gap,
                        childAspectRatio: 1.12,
                      ),
                      itemCount: images.length + videos.length,
                      itemBuilder: (context, index) {
                        final isVideo = index >= images.length;

                        final value = isVideo
                            ? videos[index - images.length]
                            : images[index];

                        final linkedPoster = isVideo
                            ? _qcLinkedPoster(value)
                            : '';
                        final preview = linkedPoster.isNotEmpty
                            ? linkedPoster
                            : images.isNotEmpty
                            ? _media(images.first)
                            : '';
                        final caption = isVideo
                            ? ''
                            : _text(photoTitles[value]);

                        return Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Expanded(
                              child: Material(
                                color: const Color(0xfff5f5f5),
                                borderRadius: BorderRadius.circular(6),
                                clipBehavior: Clip.antiAlias,
                                child: InkWell(
                                  onTap: () {
                                    showDialog<void>(
                                      context: dialogContext,
                                      builder: (_) => QcMediaViewer(
                                        title: title,
                                        initialIndex: index,
                                        imageCaptions: [
                                          for (final image in images)
                                            _text(photoTitles[image]),
                                        ],
                                        images: images.map(_media).toList(),
                                        videos: videos.map((item) {
                                          final uri = Uri.tryParse(item);

                                          return uri != null &&
                                                  uri.scheme == 'https' &&
                                                  uri.host.isNotEmpty
                                              ? item
                                              : _media(item);
                                        }).toList(),
                                      ),
                                    );
                                  },
                                  child: Stack(
                                    fit: StackFit.expand,
                                    children: [
                                      if (!isVideo)
                                        _image(value)
                                      else if (preview.isNotEmpty)
                                        Image.network(
                                          preview,
                                          fit: BoxFit.cover,
                                          errorBuilder: (_, _, _) =>
                                              const SizedBox.shrink(),
                                        ),
                                      if (isVideo)
                                        const Center(
                                          child: Icon(
                                            Icons.play_circle_fill,
                                            color: Color(0xff555555),
                                            size: 48,
                                          ),
                                        ),
                                    ],
                                  ),
                                ),
                              ),
                            ),
                            if (caption.isNotEmpty)
                              Padding(
                                padding: const EdgeInsets.only(top: 6),
                                child: Text(
                                  caption,
                                  maxLines: 2,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                    fontSize: 13,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                              ),
                          ],
                        );
                      },
                    );
                  },
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  String _qcLinkedPoster(String value) {
    final id = qcYoutubeId(value);
    if (id != null) {
      return 'https://i.ytimg.com/vi/$id/hqdefault.jpg';
    }
    final preview = qcDrivePreview(value);
    if (preview == null) return '';
    final uri = Uri.parse(preview);
    if (uri.pathSegments.length < 3) return '';
    final key = uri.queryParameters['resourcekey'];
    return Uri.https('drive.google.com', '/thumbnail', {
      'id': uri.pathSegments[2],
      'sz': 'w800',
      if (key != null) 'resourcekey': key,
    }).toString();
  }

  List<String> _qcValidLinkedVideos(Map project) => _linkedVideos(project)
      .where(
        (value) => qcYoutubeId(value) != null || qcDrivePreview(value) != null,
      )
      .toList();

  List<Map> _qcAllVideoCards() {
    final result = <Map>[..._records(p['videos'])];

    for (final project in _records(p['projects'])) {
      final name = _text(project['name']);
      final cover = _text(project['cover']);
      final images = _strings(project['images']);

      final poster = cover.isNotEmpty
          ? cover
          : images.isNotEmpty
          ? images.first
          : '';

      final files = <String>{..._strings(project['videos'])}.toList();

      for (var i = 0; i < files.length; i++) {
        result.add({
          'title': files.length == 1 ? name : '$name · video ${i + 1}',
          'file': files[i],
          'thumbnail': poster,
        });
      }

      final linked = _qcValidLinkedVideos(project);

      for (var i = 0; i < linked.length; i++) {
        result.add({
          'title': linked.length == 1
              ? '$name · Video'
              : '$name · Video ${i + 1}',
          'url': linked[i],
          'thumbnail': '',
        });
      }
    }

    return result;
  }

  Widget _qcProjectsAndVideos() {
    final projects = _records(p['projects']);
    final videos = _qcAllVideoCards();

    final showVideos =
        _qcTabSelection ?? (projects.isEmpty && videos.isNotEmpty);

    Widget tab(bool videoTab, int count, String singular) {
      final selected = showVideos == videoTab;

      return Semantics(
        selected: selected,
        button: true,
        child: Material(
          color: selected ? const Color(0xff222222) : Colors.transparent,
          borderRadius: BorderRadius.circular(999),
          child: InkWell(
            borderRadius: BorderRadius.circular(999),
            onTap: () {
              if (selected) return;

              setState(() {
                _qcTabSelection = videoTab;
                _qcProjectLimit = 6;
                _qcVideoLimit = 6;
              });
            },
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
              child: Text(
                '$count ${count == 1 ? singular : "${singular}s"}',
                style: TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w600,
                  color: selected ? Colors.white : const Color(0xff777777),
                ),
              ),
            ),
          ),
        ),
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            tab(false, projects.length, 'Project'),
            const SizedBox(width: 4),
            tab(true, videos.length, 'Video'),
          ],
        ),
        const SizedBox(height: 18),
        if (!showVideos) _projectTags(),
        _qcMediaCards(showVideos ? videos : projects, videos: showVideos),
      ],
    );
  }

  Widget _qcMediaCards(List<Map> cards, {required bool videos}) {
    if (cards.isEmpty) {
      return Text(
        videos ? 'No videos yet.' : 'No projects to display.',
        style: const TextStyle(color: Color(0xff858585)),
      );
    }

    return LayoutBuilder(
      builder: (context, constraints) {
        final mobile = constraints.maxWidth <= 640;
        final gap = mobile ? 10.0 : 16.0;
        final width = (constraints.maxWidth - gap) / 2;
        final limit = videos ? _qcVideoLimit : _qcProjectLimit;
        final visible = cards.take(limit).toList();
        final remaining = cards.length - visible.length;

        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Wrap(
              spacing: gap,
              runSpacing: mobile ? 14 : 20,
              children: [
                for (final card in visible)
                  SizedBox(
                    width: width,
                    child: _qcMediaCard(card, videos, mobile),
                  ),
              ],
            ),
            if (remaining > 0)
              Padding(
                padding: const EdgeInsets.only(top: 22),
                child: Center(
                  child: OutlinedButton(
                    style: OutlinedButton.styleFrom(
                      foregroundColor: const Color(0xff222222),
                      side: const BorderSide(color: Color(0xff222222)),
                      padding: const EdgeInsets.symmetric(
                        horizontal: 20,
                        vertical: 12,
                      ),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(6),
                      ),
                    ),
                    onPressed: () => setState(() {
                      if (videos) {
                        _qcVideoLimit += 6;
                      } else {
                        _qcProjectLimit += 6;
                      }
                    }),
                    child: Text(
                      'Load Next ${remaining < 6 ? remaining : 6} ${videos ? "Videos" : "Projects"}',
                    ),
                  ),
                ),
              ),
          ],
        );
      },
    );
  }

  Widget _qcMediaCard(Map card, bool videos, bool mobile) {
    final cover = _text(card[videos ? 'thumbnail' : 'cover']);
    final images = <String>{
      if (!videos && cover.isNotEmpty) cover,
      ..._strings(card['images']),
    }.toList();
    final title = _text(card[videos ? 'title' : 'name']);
    final count = images.length;
    final source = _text(card['url']);
    String poster = cover.isNotEmpty ? _media(cover) : '';

    if (poster.isEmpty && images.isNotEmpty) {
      poster = _media(images.first);
    }

    final linked = videos ? <String>[source] : _qcValidLinkedVideos(card);

    final videoCount = videos
        ? 0
        : _strings(card['videos']).length + linked.length;

    if (videos || poster.isEmpty) {
      for (final value in linked) {
        final candidate = _qcLinkedPoster(value);
        if (candidate.isNotEmpty) {
          poster = candidate;
          break;
        }
      }
    }

    final photoLabel = '$count ${count == 1 ? "photo" : "photos"}';
    final caption = videoCount == 0
        ? photoLabel
        : '$photoLabel · $videoCount ${videoCount == 1 ? "video" : "videos"}';

    return Material(
      color: Colors.white,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(videos ? 12 : 8),
        side: videos
            ? BorderSide.none
            : const BorderSide(color: Color(0xffe6e9e3)),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => _qcOpenMediaCard(card, videos),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            AspectRatio(
              aspectRatio: videos ? 1.4 : 1.56,
              child: Stack(
                fit: StackFit.expand,
                children: [
                  const ColoredBox(color: Color(0xfff5f5f5)),
                  if (poster.isNotEmpty)
                    Image.network(
                      poster,
                      fit: BoxFit.cover,
                      errorBuilder: (_, _, _) =>
                          const Center(child: Icon(Icons.image_outlined)),
                    )
                  else
                    Center(
                      child: Text(
                        title.isEmpty ? '' : title.characters.first,
                        style: const TextStyle(fontSize: 28),
                      ),
                    ),
                  if (videos)
                    Center(
                      child: Container(
                        width: 52,
                        height: 52,
                        decoration: const BoxDecoration(
                          color: Color(0xaa000000),
                          shape: BoxShape.circle,
                        ),
                        child: const Icon(
                          Icons.play_arrow,
                          color: Colors.white,
                          size: 30,
                        ),
                      ),
                    ),
                  if (!videos && !mobile && count > 0 && videoCount == 0)
                    Positioned(
                      left: 10,
                      bottom: 10,
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 8,
                          vertical: 3,
                        ),
                        decoration: BoxDecoration(
                          color: const Color(0xcc14200a),
                          borderRadius: BorderRadius.circular(6),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(
                              Icons.photo_camera_outlined,
                              color: Colors.white,
                              size: 14,
                            ),
                            const SizedBox(width: 5),
                            Text(
                              '$count',
                              style: const TextStyle(
                                color: Colors.white,
                                fontSize: 12,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                ],
              ),
            ),
            Padding(
              padding: EdgeInsets.fromLTRB(
                videos ? 0 : (mobile ? 10 : 16),
                videos ? 8 : (mobile ? 10 : 14),
                videos ? 0 : (mobile ? 10 : 16),
                videos ? 0 : (mobile ? 4 : 14),
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Text(
                      title,
                      style: TextStyle(
                        color: const Color(0xff222222),
                        fontSize: videos || mobile ? 14 : 16,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                  if (!videos)
                    const Icon(
                      Icons.north_east,
                      size: 16,
                      color: Color(0xff203b16),
                    ),
                ],
              ),
            ),
            if (!videos && (mobile || videoCount > 0))
              Padding(
                padding: const EdgeInsets.fromLTRB(10, 0, 10, 10),
                child: Text(
                  caption,
                  style: const TextStyle(
                    fontSize: 12,
                    color: Color(0xff858585),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }

  void _qcOpenMediaCard(Map card, bool videos) {
    final title = _text(card[videos ? 'title' : 'name']);
    final cover = _text(card['cover']);
    final images = <String>{
      if (cover.isNotEmpty) cover,
      ..._strings(card['images']),
    }.toList();

    final files = <String>[
      if (_text(card['file']).isNotEmpty) _text(card['file']),
      ..._strings(card['videos']),
      ..._qcValidLinkedVideos(card),
    ];

    if (videos) {
      final file = _text(card['file']);
      final url = _text(card['url']);
      final media = file.isNotEmpty
          ? _media(file)
          : url.isNotEmpty
          ? url
          : files.isNotEmpty
          ? (files.first.startsWith('https://')
                ? files.first
                : _media(files.first))
          : '';

      if (media.isEmpty) return;

      showDialog<void>(
        context: context,
        builder: (dialogContext) => Dialog(
          insetPadding: const EdgeInsets.all(12),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 900),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Padding(
                        padding: const EdgeInsets.all(12),
                        child: Text(title),
                      ),
                    ),
                    IconButton(
                      onPressed: () => Navigator.of(dialogContext).pop(),
                      icon: const Icon(Icons.close),
                    ),
                  ],
                ),
                QcProfileVideo(
                  source: media,
                  uploaded:
                      file.isNotEmpty ||
                      (url.isEmpty &&
                          files.isNotEmpty &&
                          !files.first.startsWith('https://')),
                  initiallyPlaying: true,
                ),
              ],
            ),
          ),
        ),
      );
      return;
    }

    if (images.isEmpty && files.isEmpty) return;

    if (!videos) {
      _projectGallery(
        title,
        images,
        files,
        photoTitles: card['photoTitles'] is Map
            ? Map<String, dynamic>.from(card['photoTitles'] as Map)
            : const {},
      );
      return;
    }

    _gallery(title, images, files);
  }

  Widget _cards(
    List<Map> cards, {
    bool ideabooks = false,
    bool videos = false,
  }) {
    if (cards.isEmpty) {
      return Text(
        videos ? 'No videos yet.' : 'No projects yet.',
        style: const TextStyle(color: _muted),
      );
    }
    return LayoutBuilder(
      builder: (context, constraints) => SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: cards.map((card) {
            final cover = _text(card[videos ? 'thumbnail' : 'cover']);
            final images = {
              if (cover.isNotEmpty) cover,
              ..._strings(card['images']),
            }.toList();
            final files = [
              if (_text(card['file']).isNotEmpty) _text(card['file']),
              ..._strings(card['videos']),
              ..._linkedVideos(card),
            ];
            final title = _text(card[videos ? 'title' : 'name']);
            return Padding(
              padding: const EdgeInsets.only(right: 12),
              child: SizedBox(
                width: (constraints.maxWidth * .70)
                    .clamp(0.0, 295.0)
                    .toDouble(),
                child: InkWell(
                  onTap: () {
                    if (videos && _text(card['url']).isNotEmpty) {
                      _open(_text(card['url']));
                      return;
                    }
                    if (images.isNotEmpty || files.isNotEmpty) {
                      if (!ideabooks && !videos) {
                        _projectGallery(title, images, files);
                      } else {
                        _gallery(title, images, files);
                      }
                    }
                  },
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      ClipRRect(
                        borderRadius: BorderRadius.circular(4),
                        child: AspectRatio(
                          aspectRatio: videos ? 1.6 : 1,
                          child: Stack(
                            fit: StackFit.expand,
                            children: [
                              if (images.isNotEmpty)
                                _image(images.first)
                              else
                                const ColoredBox(
                                  color: _soft,
                                  child: Icon(
                                    Icons.photo_library_outlined,
                                    color: _forest,
                                    size: 32,
                                  ),
                                ),
                              if (videos)
                                const Center(
                                  child: Icon(
                                    Icons.play_circle_fill,
                                    color: Colors.white,
                                    size: 42,
                                  ),
                                ),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        title,
                        style: const TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      if (!videos)
                        Text(
                          '${card['imageCount'] ?? _strings(card['images']).length} Images',
                          style: const TextStyle(fontSize: 12, color: _muted),
                        ),
                    ],
                  ),
                ),
              ),
            );
          }).toList(),
        ),
      ),
    );
  }

  Widget _projectTags() {
    final tags = <String, String>{};

    for (final project in _records(p['projects'])) {
      for (final value in _strings(project['tags'])) {
        final tag = value.trim();

        if (tag.isNotEmpty) {
          tags.putIfAbsent(tag.toLowerCase(), () => tag);
        }
      }
    }

    if (tags.isEmpty) return const SizedBox.shrink();

    final visible = _tagsExpanded ? tags.values : tags.values.take(4);

    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Wrap(
        spacing: 8,
        runSpacing: 8,
        crossAxisAlignment: WrapCrossAlignment.center,
        children: [
          for (final tag in visible)
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
              decoration: BoxDecoration(
                color: const Color(0xfff7f8f6),
                border: Border.all(color: const Color(0xffe6e9e3)),
                borderRadius: BorderRadius.circular(6),
              ),
              child: Text(tag, style: const TextStyle(fontSize: 13)),
            ),
          if (tags.length > 4)
            TextButton(
              onPressed: () => setState(() => _tagsExpanded = !_tagsExpanded),
              child: Text(_tagsExpanded ? 'Show less' : 'Read more'),
            ),
        ],
      ),
    );
  }

  Widget _logo() {
    final logo = _text(p['logo']);
    Widget fallback = Center(
      child: Text(
        name.isEmpty ? 'C' : name.characters.first.toUpperCase(),
        style: const TextStyle(
          fontSize: 32,
          fontWeight: FontWeight.w800,
          color: _forest,
        ),
      ),
    );
    if (logo.isNotEmpty) {
      try {
        fallback = Image.memory(
          base64Decode(logo.contains(',') ? logo.split(',').last : logo),
          fit: BoxFit.contain,
          errorBuilder: (_, _, _) => const Icon(Icons.business),
        );
      } catch (_) {}
    }
    return Container(
      width: 116,
      height: 116,
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.zero,
        border: Border.all(color: Colors.white, width: 2),
        boxShadow: const [
          BoxShadow(
            color: Color(0x20000000),
            blurRadius: 8,
            offset: Offset(0, 3),
          ),
        ],
      ),
      child: fallback,
    );
  }

  Widget _qcHighlight() {
    final videos = _records(p['videos']);
    final selected = _text(p['mainVideoId']);

    final matches = videos.where(
      (v) => selected.isNotEmpty && _text(v['id']) == selected,
    );

    if (matches.isEmpty) {
      return const SizedBox.shrink();
    }

    final video = matches.first;
    final file = _text(video['file']);
    final url = _text(video['url']);
    final source = file.isNotEmpty ? _media(file) : url;

    final uri = Uri.tryParse(source);

    if (uri == null ||
        uri.scheme != 'https' ||
        uri.host.isEmpty ||
        uri.userInfo.isNotEmpty) {
      return const SizedBox.shrink();
    }

    final thumbnail = _text(video['thumbnail']);
    final covers = _strings(p['coverImages']);
    final youtubeId = qcYoutubeId(url);

    String poster = thumbnail.isNotEmpty ? _media(thumbnail) : '';

    if (poster.isEmpty && youtubeId != null) {
      poster = 'https://i.ytimg.com/vi/$youtubeId/hqdefault.jpg';
    }

    if (poster.isEmpty && covers.isNotEmpty) {
      poster = _media(covers.first);
    }

    if (poster.isEmpty) {
      final preview = qcDrivePreview(url);

      if (preview != null) {
        final drive = Uri.parse(preview);
        final segments = drive.pathSegments;

        if (segments.length >= 3) {
          final resourceKey = drive.queryParameters['resourcekey'];

          poster = Uri.https('drive.google.com', '/thumbnail', {
            'id': segments[2],
            'sz': 'w800',
            if (resourceKey != null) 'resourcekey': resourceKey,
          }).toString();
        }
      }
    }

    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: QcProfileVideo(
        key: ValueKey(source),
        source: source,
        thumbnail: poster,
        uploaded: file.isNotEmpty,
        highlight: true,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final services = _strings(p['services']);
    final areas = _strings(p['areas']);
    final credentials = _records(p['credentials']);
    final awards = _records(p['awards']);
    final books = _records(p['ideabooks']);
    final reviews = _records(p['reviews']);
    final materials = _records(p['materials']);
    final lists = _records(p['listCategories']);
    final sections = <String, String>{
      'projects': 'Projects',
      if (_text(p['about']).isNotEmpty) 'about': 'About Us',
      if (materials.isNotEmpty || p['materialsUnavailable'] == true)
        'materials': 'Materials',
      if (lists.isNotEmpty) 'lists': 'Lists',
      'business': 'Business',
      if (services.isNotEmpty) 'services': 'Services',
      if (areas.isNotEmpty) 'areas': 'Areas',
      if (awards.isNotEmpty) 'awards': 'Awards',
      if (credentials.isNotEmpty) 'credentials': 'Credentials',
      'reviews': 'Reviews',
      if (books.isNotEmpty) 'ideabooks': 'Ideabooks',
    };
    return Theme(
      data: Theme.of(context).copyWith(
        textTheme: Theme.of(context).textTheme.apply(
          fontFamily: 'PlusJakartaSans',
          bodyColor: _ink,
          displayColor: _ink,
        ),
      ),
      child: Builder(
        builder: (context) => DefaultTextStyle(
          style: Theme.of(context).textTheme.bodyMedium!
              .copyWith(fontSize: 14, height: 1.6),

          child: CustomScrollView(
            key: _qcViewportKey,
            controller: _qcScrollController,
            slivers: [
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
                  child: QcProfileHeader(
                    profile: p,
                    logo: _logo(),
                    image: (id) => _image(id),
                    open: _open,
                    customer: !widget.isOwner,
                  ),
                ),
              ),
              SliverPersistentHeader(
                key: _qcTabsKey,
                pinned: true,
                delegate: _QcStickyTabsDelegate(
                  child: Container(
                    height: 53,
                    decoration: const BoxDecoration(
                      color: Colors.white,
                      border: Border(
                        top: BorderSide(color: Color(0xFFE5E5E5)),
                        bottom: BorderSide(color: Color(0xFFE5E5E5)),
                      ),
                    ),
                    child: SingleChildScrollView(
                      scrollDirection: Axis.horizontal,
                      child: Row(
                        children: [
                          for (final section in sections.entries)
                            InkWell(
                              onTap: () => _qcNavigate(section.key),
                              child: Container(
                                alignment: Alignment.center,
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 16,
                                ),
                                decoration: BoxDecoration(
                                  border: Border(
                                    bottom: BorderSide(
                                      width: 3,
                                      color: _qcActiveSection == section.key
                                          ? Colors.black
                                          : Colors.transparent,
                                    ),
                                  ),
                                ),
                                child: Text(
                                  section.value,
                                  style: TextStyle(
                                    fontSize: 16,
                                    color: Colors.black,
                                    fontWeight: _qcActiveSection == section.key
                                        ? FontWeight.w600
                                        : FontWeight.w400,
                                  ),
                                ),
                              ),
                            ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
              SliverToBoxAdapter(
                child: LayoutBuilder(
                  builder: (context, constraints) => Padding(
                    padding: EdgeInsets.symmetric(
                      horizontal: constraints.maxWidth <= 767 ? 0 : 16,
                    ),
                    child: _qcHighlight(),
                  ),
                ),
              ),
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      _section('projects', '', [_qcProjectsAndVideos()]),
                      if (_text(p['about']).isNotEmpty)
                        _section('about', '', [
                          Text(
                            _text(p['about']),
                            maxLines: _expanded ? null : 3,
                            overflow: _expanded ? null : TextOverflow.ellipsis,
                          ),
                          TextButton(
                            onPressed: () =>
                                setState(() => _expanded = !_expanded),
                            child: Text(_expanded ? 'Read less' : 'Read more'),
                          ),
                        ]),
                      if (lists.isNotEmpty)
                        _section('lists', 'Lists', [_collectionTabs(lists)]),
                      _section('business', 'Business Details', [
                        if (_text(p['businessCategory']).isNotEmpty)
                          _detail('Category', p['businessCategory']),

                        if (_text(p['phone']).isNotEmpty)
                          _detail(
                            'Phone Number',
                            p['phone'],
                            url: 'tel:${p['phone']}',
                          ),

                        if (_text(p['website']).isNotEmpty)
                          _detail('Website', p['website'], url: p['website']),
                        if (_text(p['address']).isNotEmpty)
                          _detail('Address', p['address']),
                        if (_records(p['socialLinks']).isNotEmpty)
                          Wrap(
                            spacing: 12,
                            runSpacing: 8,
                            children: [
                              for (final link in _records(p['socialLinks']))
                                Tooltip(
                                  message: _text(link['label']),
                                  child: InkWell(
                                    onTap: () => _open(_text(link['url'])),
                                    borderRadius: BorderRadius.circular(20),
                                    child: Container(
                                      width: 34,
                                      height: 34,
                                      alignment: Alignment.center,
                                      decoration: const BoxDecoration(
                                        color: Color(0xFF777777),
                                        shape: BoxShape.circle,
                                      ),
                                      child: Text(
                                        _qcSocialSymbol(_text(link['label'])),
                                        style: const TextStyle(
                                          color: Colors.white,
                                          fontSize: 14,
                                          fontWeight: FontWeight.w700,
                                        ),
                                      ),
                                    ),
                                  ),
                                ),
                            ],
                          ),
                      ]),
                      if (services.isNotEmpty)
                        _section('services', 'Services Provided', [
                          Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: services
                                .map(
                                  (s) => Padding(
                                    padding: const EdgeInsets.only(bottom: 8),
                                    child: Text(
                                      s,
                                      style: const TextStyle(
                                        fontSize: 16,
                                        height: 1.45,
                                        color: Color(0xFF292929),
                                      ),
                                    ),
                                  ),
                                )
                                .toList(),
                          ),
                        ]),
                      if (areas.isNotEmpty)
                        _section('areas', 'Areas Served', [
                          Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: areas
                                .map(
                                  (s) => Padding(
                                    padding: const EdgeInsets.only(bottom: 8),
                                    child: Text(
                                      s,
                                      style: const TextStyle(
                                        fontSize: 16,
                                        height: 1.45,
                                        color: Color(0xFF292929),
                                      ),
                                    ),
                                  ),
                                )
                                .toList(),
                          ),
                        ]),
                      if (awards.isNotEmpty)
                        _section(
                          'awards',
                          '${awards.length} Quality Pro ${awards.length == 1 ? "Award" : "Awards"}',
                          [
                            SingleChildScrollView(
                              scrollDirection: Axis.horizontal,
                              child: Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  for (final award in awards)
                                    Padding(
                                      padding: const EdgeInsets.only(right: 16),
                                      child: SizedBox(
                                        width: 76,
                                        child: Column(
                                          children: [
                                            SizedBox(
                                              width: 64,
                                              height: 64,
                                              child:
                                                  _text(award['image']).isEmpty
                                                  ? const Icon(
                                                      Icons
                                                          .emoji_events_outlined,
                                                      size: 40,
                                                    )
                                                  : _image(award['image']),
                                            ),
                                            const SizedBox(height: 6),
                                            Text(
                                              _text(award['name']),
                                              textAlign: TextAlign.center,
                                              style: const TextStyle(
                                                fontSize: 12,
                                                height: 1.3,
                                              ),
                                            ),
                                          ],
                                        ),
                                      ),
                                    ),
                                ],
                              ),
                            ),
                          ],
                        ),
                      if (credentials.isNotEmpty)
                        _section('credentials', 'Credentials', [
                          Text(
                            '${credentials.length} Credentials',
                            style: const TextStyle(color: _muted, fontSize: 13),
                          ),
                          for (final item in credentials)
                            ListTile(
                              contentPadding: EdgeInsets.zero,
                              leading: SizedBox(
                                width: 42,
                                height: 42,
                                child: _text(item['badge']).isEmpty
                                    ? const Icon(
                                        Icons.verified_outlined,
                                        color: _forest,
                                      )
                                    : _image(item['badge']),
                              ),
                              title: Text(_text(item['name'])),
                            ),
                        ]),
                      QcFindPros(
                        serviceIds: _strings(p['serviceIds']),
                        onSearch: (area, service) {
                          Navigator.of(context).push(
                            MaterialPageRoute(
                              builder: (_) =>
                                  QcProsResults(area: area, service: service),
                            ),
                          );
                        },
                      ),

                      _section(
                        'reviews',
                        '${reviews.length} Reviews for $name',
                        [
                          QcProfileReviews(
                            slug: _text(p['slug']),
                            businessName: name,
                            reviews: reviews.cast<Map>(),
                            isOwner: widget.isOwner,
                          ),
                        ],
                      ),
                      if (materials.isNotEmpty ||
                          p['materialsUnavailable'] == true)
                        _section('materials', '${materials.length} Materials', [
                          if (p['materialsUnavailable'] == true)
                            const Text(
                              'Materials are temporarily unavailable.',
                            ),
                          if (materials.isNotEmpty) _materialCards(materials),
                        ]),
                      if (books.isNotEmpty)
                        _section('ideabooks', '${books.length} Ideabooks', [
                          _cards(books, ideabooks: true),
                        ]),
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
}

class QcProfileHeader extends StatefulWidget {
  const QcProfileHeader({
    super.key,
    required this.profile,
    required this.logo,
    required this.image,
    required this.open,
    required this.customer,
  });

  final Map<String, dynamic> profile;
  final Widget logo;
  final Widget Function(String) image;
  final Future<void> Function(String) open;
  final bool customer;

  @override
  State<QcProfileHeader> createState() => _QcProfileHeaderState();
}

class _QcProfileHeaderState extends State<QcProfileHeader> {
  final PageController _coverController = PageController();
  int _index = 0;
  Timer? _coverTimer;
  DateTime _lastCoverInteraction = DateTime.now();
  bool _saved = false;

  Map<String, dynamic> get p => widget.profile;
  String get slug => _text(p['slug']);
  String get storageKey => 'qc-saved-professional:$slug';

  String get profileUrl {
    const site = String.fromEnvironment(
      'EDEN_WEBSITE_URL',
      defaultValue: 'https://qualitycopilot.ca',
    );
    return '${site.replaceAll(RegExp(r'/+$'), '')}/${Uri.encodeComponent(slug)}';
  }

  @override
  void initState() {
    super.initState();
    _loadSaved();
    _coverTimer = Timer.periodic(const Duration(seconds: 5), (_) {
      if (!mounted || !_coverController.hasClients) return;
      if (!TickerMode.of(context)) return;
      if (MediaQuery.of(context).disableAnimations) return;
      if (WidgetsBinding.instance.lifecycleState != AppLifecycleState.resumed)
        return;
      if (ModalRoute.of(context)?.isCurrent == false) return;
      if (_coverController.position.isScrollingNotifier.value) return;
      if (DateTime.now().difference(_lastCoverInteraction).inSeconds < 5)
        return;
      final count = _strings(p['coverImages']).length;
      if (count > 1) _move(1, count);
    });
  }

  Future<void> _loadSaved() async {
    final prefs = await SharedPreferences.getInstance();
    if (mounted) setState(() => _saved = prefs.getBool(storageKey) ?? false);
  }

  Future<void> _save() async {
    final prefs = await SharedPreferences.getInstance();
    final next = !_saved;
    await prefs.setBool(storageKey, next);
    if (mounted) setState(() => _saved = next);
  }

  Future<void> _share() async {
    await Clipboard.setData(ClipboardData(text: profileUrl));
    if (mounted) {
      ScaffoldMessenger.of(context)
          .showSnackBar(const SnackBar(content: Text('Profile link copied.')));
    }
  }

  @override
  void dispose() {
    _coverTimer?.cancel();
    _coverController.dispose();
    super.dispose();
  }

  Widget _action(IconData icon, String label, VoidCallback? tap) {
    return Expanded(
      child: InkWell(
        onTap: tap,
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 12),
          child: Column(
            children: [
              Icon(
                icon,
                size: 23,
                color: tap == null ? Colors.black26 : Colors.black54,
              ),
              const SizedBox(height: 5),
              Text(
                label,
                style: TextStyle(
                  fontSize: 14,
                  color: tap == null ? Colors.black26 : Colors.black54,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  void _move(int delta, int count) {
    if (count < 2 || !_coverController.hasClients) return;
    _lastCoverInteraction = DateTime.now();
    _coverController.animateToPage(
      (_index + delta + count) % count,
      duration: const Duration(milliseconds: 250),
      curve: Curves.easeOut,
    );
  }

  Widget _arrow(IconData icon, VoidCallback tap) {
    return Material(
      color: Colors.black38,
      shape: const CircleBorder(),
      child: InkWell(
        customBorder: const CircleBorder(),
        onTap: tap,
        child: SizedBox(
          width: 30,
          height: 30,
          child: Icon(icon, color: Colors.white, size: 22),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final sliderMode = _text(p['coverMode']) == 'slider';
    final allCovers = _strings(p['coverImages']);
    final covers = sliderMode ? allCovers : allCovers.take(1).toList();
    final reviews = _records(p['reviews']);
    final ratings = reviews
        .map((r) => r['rating'])
        .whereType<num>()
        .where((r) => r >= 1 && r <= 5)
        .toList();
    final average = ratings.isEmpty
        ? 0.0
        : ratings.reduce((a, b) => a + b) / ratings.length;
    final website = _text(p['website']);
    final address = _text(p['address']);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        LayoutBuilder(
          builder: (context, constraints) {
            final height =
                (constraints.maxWidth + 32) /
                (sliderMode && covers.isNotEmpty
                    ? 2.1
                    : (covers.isEmpty ? 3 : 3.85));
            return SizedBox(
              height: height + (sliderMode ? 66 : 46),
              child: Stack(
                clipBehavior: Clip.none,
                alignment: Alignment.topCenter,
                children: [
                  Positioned(
                    left: sliderMode ? 0 : -16,
                    right: sliderMode ? 0 : -16,
                    top: sliderMode ? 10 : 0,
                    height: height,
                    child: covers.isEmpty
                        ? const ColoredBox(color: Color(0xFFF0F0F0))
                        : PageView.builder(
                            controller: _coverController,
                            itemCount: covers.length,
                            onPageChanged: (i) {
                              _lastCoverInteraction = DateTime.now();
                              if (mounted) setState(() => _index = i);
                            },
                            itemBuilder: (_, i) => widget.image(covers[i]),
                          ),
                  ),
                  if (covers.length > 1) ...[
                    Positioned(
                      left: 0,
                      top: height / 2 - 15 + (sliderMode ? 10 : 0),
                      child: _arrow(
                        Icons.chevron_left,
                        () => _move(-1, covers.length),
                      ),
                    ),
                    Positioned(
                      right: 0,
                      top: height / 2 - 15 + (sliderMode ? 10 : 0),
                      child: _arrow(
                        Icons.chevron_right,
                        () => _move(1, covers.length),
                      ),
                    ),
                    Positioned(
                      left: 0,
                      top: height - 15 + (sliderMode ? 10 : 0),
                      child: Row(
                        children: List.generate(
                          covers.length,
                          (i) => Container(
                            margin: const EdgeInsets.only(right: 4),
                            width: 6,
                            height: 6,
                            decoration: BoxDecoration(
                              shape: BoxShape.circle,
                              color: i == _index
                                  ? Colors.white
                                  : Colors.white54,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ],
                  Positioned(
                    bottom: 0,
                    child: sliderMode
                        ? SizedBox(width: 92, height: 92, child: widget.logo)
                        : widget.logo,
                  ),
                ],
              ),
            );
          },
        ),
        const SizedBox(height: 16),
        Text(
          _text(p['businessName']),
          textAlign: TextAlign.center,
          style: const TextStyle(
            fontSize: 20,
            height: 1.35,
            fontWeight: FontWeight.w600,
            letterSpacing: -.35,
            color: Color(0xFF222222),
          ),
        ),
        const SizedBox(height: 5),
        Wrap(
          alignment: WrapAlignment.center,
          crossAxisAlignment: WrapCrossAlignment.center,
          spacing: 5,
          children: [
            if (ratings.isNotEmpty)
              Text(
                average.toStringAsFixed(1),
                style: const TextStyle(color: Color(0xFFD6AD3C)),
              ),
            Row(
              mainAxisSize: MainAxisSize.min,
              children: List.generate(
                5,
                (i) => Icon(
                  Icons.star,
                  size: 16,
                  color: i < average.round()
                      ? const Color(0xFFE3B83D)
                      : const Color(0xFFE8E2D3),
                ),
              ),
            ),
            Text(
              '${reviews.length} ${reviews.length == 1 ? "Review" : "Reviews"}',
              style: const TextStyle(fontSize: 14, color: Color(0xFF858585)),
            ),
          ],
        ),
        if (address.isNotEmpty) ...[
          const SizedBox(height: 12),
          Text(
            address,
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 14, color: Color(0xFF808080)),
          ),
        ],
        const SizedBox(height: 17),
        if (widget.customer)
          SizedBox(
            height: 40,
            child: FilledButton.icon(
              style: FilledButton.styleFrom(
                backgroundColor: const Color(0xFF222222),
                foregroundColor: Colors.white,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(4),
                ),
              ),

              onPressed: () {
                qcSendMessage(
                  context,
                  slug,
                  businessName: _text(p['businessName']),
                );
              },

              icon: const Icon(Icons.mail_outline, size: 18),
              label: const Text('Send Message', style: TextStyle(fontSize: 16)),
            ),
          ),
        Row(
          children: [
            if (widget.customer)
              _action(
                _saved ? Icons.favorite : Icons.favorite_border,
                _saved ? 'Saved' : 'Save',
                _save,
              ),
            _action(Icons.ios_share, 'Share', _share),
            _action(
              Icons.language,
              'Website',
              website.isEmpty ? null : () => widget.open(website),
            ),
          ],
        ),
        const Divider(height: 1, color: Color(0xFFDDDDDD)),
      ],
    );
  }
}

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

String _qcSocialSymbol(String label) {
  final value = label.toLowerCase();
  if (value.contains('facebook')) return 'f';
  if (value.contains('linkedin')) return 'in';
  if (value.contains('instagram')) return '◎';
  if (value.contains('youtube')) return '▶';
  if (value.contains('twitter') || value == 'x') return 'X';
  return '↗';
}
