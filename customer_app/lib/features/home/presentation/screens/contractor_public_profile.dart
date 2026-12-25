import 'dart:async';
import 'qc_ideas_collections.dart';
import 'qc_profile_reviews.dart';
import 'customer_pros.dart';
import 'qc_find_pros.dart';

import 'dart:convert';

import 'package:flutter/material.dart';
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
      return profile is Map ? Map<String, dynamic>.from(profile) : null;
    });

final publishedContractorProfileProvider = FutureProvider.autoDispose
    .family<Map<String, dynamic>, String>((ref, slug) async {
      final response = await ref
          .watch(apiClientProvider)
          .get('/public-contractors/${Uri.encodeComponent(slug)}');
      return Map<String, dynamic>.from(response.data as Map);
    });

class PublishedContractorProfile extends ConsumerWidget {
  const PublishedContractorProfile({super.key, required this.slug});
  final String slug;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final provider = publishedContractorProfileProvider(slug);
    return Scaffold(
      backgroundColor: Colors.white,
      appBar: AppBar(title: const Text('Professional profile')),
      body: ref
          .watch(provider)
          .when(
            loading: () => const Center(child: CircularProgressIndicator()),
            error: (_, _) => Center(
              child: TextButton(
                onPressed: () => ref.invalidate(provider),
                child: const Text('Profile unavailable. Try again'),
              ),
            ),
            data: (profile) => Center(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 1000),
                child: _ProfilePage(profile: profile, isOwner: false),
              ),
            ),
          ),
    );
  }
}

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
            : _ProfilePage(profile: profile, isOwner: true),
      );
}

const _ink = Color(0xFF16171F);
const _muted = Color(0xFF646B64);
const _soft = Color(0xFFEAF4D9);
const _forest = Color(0xFF203B16);

List<String> _strings(dynamic value) =>
    value is List ? value.whereType<String>().toList() : [];
List<Map> _records(dynamic value) =>
    value is List ? value.whereType<Map>().toList() : [];
String _text(dynamic value) => value is String ? value : '';

class _ProfilePage extends StatefulWidget {
  const _ProfilePage({required this.profile, required this.isOwner});
  final bool isOwner;
  final Map<String, dynamic> profile;
  @override
  State<_ProfilePage> createState() => _ProfilePageState();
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
  bool _videos = false;
  Map<String, dynamic> get p => widget.profile;
  String get name => _text(p['businessName']);
  String _media(String id) =>
      '${AppConfig.apiBaseUrl.replaceAll(RegExp(r'/+$'), '')}/public-contractors/${Uri.encodeComponent(_text(p['slug']))}/media/${Uri.encodeComponent(id)}';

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
  ) => showDialog<void>(
    context: context,
    builder: (context) => Dialog.fullscreen(
      backgroundColor: Colors.white,
      child: Column(
        children: [
          AppBar(
            title: Text(title),
            automaticallyImplyLeading: false,
            actions: [CloseButton(onPressed: () => Navigator.pop(context))],
          ),
          Expanded(
            child: PageView(
              children: [
                for (final id in images)
                  InteractiveViewer(child: _image(id, fit: BoxFit.contain)),
                for (final id in videos)
                  Center(
                    child: TextButton.icon(
                      onPressed: () => _open(_media(id)),
                      icon: const Icon(Icons.play_circle),
                      label: const Text('Play video'),
                    ),
                  ),
              ],
            ),
          ),
        ],
      ),
    ),
  );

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
      builder: (context, constraints) => Wrap(
        spacing: 16,
        runSpacing: 18,
        children: cards.map((card) {
          final cover = _text(card[videos ? 'thumbnail' : 'cover']);
          final images = {
            if (cover.isNotEmpty) cover,
            ..._strings(card['images']),
          }.toList();
          final files = [
            if (_text(card['file']).isNotEmpty) _text(card['file']),
            ..._strings(card['videos']),
          ];
          final title = _text(card[videos ? 'title' : 'name']);
          return SizedBox(
            width: (constraints.maxWidth - 16) / 2,
            child: InkWell(
              onTap: () {
                if (videos && _text(card['url']).isNotEmpty) {
                  _open(_text(card['url']));
                  return;
                }
                if (images.isNotEmpty || files.isNotEmpty) {
                  _gallery(title, images, files);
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
                      fontSize: 16,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  if (!ideabooks && !videos)
                    Text(
                      '${images.length} Photos',
                      style: const TextStyle(fontSize: 12, color: _muted),
                    ),
                  if (ideabooks)
                    Text(
                      '${card['imageCount'] ?? _strings(card['images']).length} Images',
                      style: const TextStyle(fontSize: 12, color: _muted),
                    ),
                ],
              ),
            ),
          );
        }).toList(),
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
    if (matches.isEmpty) return const SizedBox.shrink();

    final video = matches.first;
    final file = _text(video['file']);
    final url = _text(video['url']);
    final source = file.isNotEmpty ? _media(file) : url;
    if (source.isEmpty) return const SizedBox.shrink();

    final thumbnail = _text(video['thumbnail']);
    final covers = _strings(p['coverImages']);
    String poster = thumbnail.isNotEmpty ? _media(thumbnail) : '';

    if (poster.isEmpty) {
      final uri = Uri.tryParse(url);
      if (uri != null) {
        String? id;
        if (uri.host == 'youtu.be' && uri.pathSegments.isNotEmpty) {
          id = uri.pathSegments.first;
        } else if ([
          'youtube.com',
          'www.youtube.com',
          'm.youtube.com',
        ].contains(uri.host)) {
          id = uri.queryParameters['v'];
          if (id == null &&
              uri.pathSegments.length > 1 &&
              ['shorts', 'embed', 'live'].contains(uri.pathSegments.first)) {
            id = uri.pathSegments[1];
          }
        }
        if (id != null && RegExp(r'^[A-Za-z0-9_-]{11}$').hasMatch(id)) {
          poster = 'https://i.ytimg.com/vi/$id/hqdefault.jpg';
        }
      }
    }

    if (poster.isEmpty && covers.isNotEmpty) poster = _media(covers.first);

    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 12),
      child: AspectRatio(
        aspectRatio: 16 / 9,
        child: Material(
          color: const Color(0xFF222222),
          child: InkWell(
            onTap: () => _open(source),
            child: Stack(
              fit: StackFit.expand,
              children: [
                if (poster.isNotEmpty)
                  Image.network(
                    poster,
                    fit: BoxFit.cover,
                    errorBuilder: (_, _, _) => const SizedBox.shrink(),
                  ),
                const ColoredBox(color: Color(0x44000000)),
                Center(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Container(
                        width: 60,
                        height: 60,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          color: Colors.black26,
                          border: Border.all(color: Colors.white, width: 2),
                        ),
                        child: const Icon(
                          Icons.play_arrow,
                          size: 36,
                          color: Colors.white,
                        ),
                      ),
                      const SizedBox(height: 12),
                      const Text(
                        'Watch my Highlight Video',
                        style: TextStyle(
                          color: Colors.white,
                          fontSize: 17,
                          fontWeight: FontWeight.w500,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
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
    final ideas = _records(p['listCategories']);
    final sections = <String, String>{
      'projects': 'Projects',
      if (_text(p['about']).isNotEmpty) 'about': 'About Us',
      'business': 'Business',
      if (services.isNotEmpty) 'services': 'Services',
      if (areas.isNotEmpty) 'areas': 'Areas',
      if (awards.isNotEmpty) 'awards': 'Awards',
      if (credentials.isNotEmpty) 'credentials': 'Credentials',
      'reviews': 'Reviews',
      if (ideas.isNotEmpty) 'ideas': 'Ideas',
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
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      _qcHighlight(),
                      _section('projects', '', [
                        Row(
                          children: [
                            ChoiceChip(
                              label: const Text('Projects'),
                              selected: !_videos,
                              onSelected: (_) =>
                                  setState(() => _videos = false),
                            ),
                            const SizedBox(width: 8),
                            ChoiceChip(
                              label: const Text('Videos'),
                              selected: _videos,
                              onSelected: (_) => setState(() => _videos = true),
                            ),
                          ],
                        ),
                        const SizedBox(height: 18),
                        _cards(
                          _records(p[_videos ? 'videos' : 'projects']),
                          videos: _videos,
                        ),
                      ]),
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
                      if (ideas.isNotEmpty)
                        _section('ideas', 'Ideas', [
                          QcIdeasCollections(
                            lists: ideas,
                            projects: _records(p['projects']),
                            image: (id) => _image(id),
                            openProject: (project) {
                              Navigator.of(context).push(
                                MaterialPageRoute(
                                  builder: (context) => Scaffold(
                                    backgroundColor: Colors.white,
                                    appBar: AppBar(
                                      title: Text(_text(project['name'])),
                                    ),
                                    body: SingleChildScrollView(
                                      padding: const EdgeInsets.all(16),
                                      child: _cards([project]),
                                    ),
                                  ),
                                ),
                              );
                            },
                          ),
                        ]),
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
                              builder: (_) => ProsResultsScreen(
                                initialService: service,
                                initialArea: area,
                              ),
                            ),
                          );
                        },
                      ),

                      _section(
                        'reviews',
                        '${(p['reviews'] is List ? p['reviews'] as List : []).length} Reviews for $name',
                        [
                          QcProfileReviews(
                            slug: _text(p['slug']),
                            businessName: name,
                            reviews: p['reviews'] is List
                                ? (p['reviews'] as List)
                                      .whereType<Map>()
                                      .toList()
                                : <Map>[],
                            isOwner: widget.isOwner,
                          ),
                        ],
                      ),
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

class _QcMessageDialog extends ConsumerStatefulWidget {
  const _QcMessageDialog({required this.slug, required this.businessName});

  final String slug;
  final String businessName;

  @override
  ConsumerState<_QcMessageDialog> createState() => _QcMessageDialogState();
}

class _QcMessageDialogState extends ConsumerState<_QcMessageDialog> {
  final _form = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _phone = TextEditingController();
  final _message = TextEditingController();

  bool _sending = false;
  String? _error;

  Future<void> _submit() async {
    if (_sending || !_form.currentState!.validate()) return;

    setState(() {
      _sending = true;
      _error = null;
    });

    try {
      final response = await ref
          .read(apiClientProvider)
          .post(
            '/public-contractors/${Uri.encodeComponent(widget.slug)}/messages',
            data: {
              'name': _name.text.trim(),
              'email': _email.text.trim(),
              'phone': _phone.text.trim(),
              'message': _message.text.trim(),
            },
          );

      if (response.data is! Map || response.data['success'] != true) {
        throw StateError('Message not confirmed');
      }

      if (mounted) Navigator.of(context).pop(true);
    } catch (_) {
      if (mounted) {
        setState(() {
          _sending = false;
          _error = 'Could not send your message. Please try again later.';
        });
      }
    }
  }

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _phone.dispose();
    _message.dispose();
    super.dispose();
  }

  Widget _field(
    TextEditingController controller,
    String label,
    int limit, {
    bool requiredField = true,
    int lines = 1,
    TextInputType? keyboard,
  }) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: TextFormField(
        controller: controller,
        enabled: !_sending,
        maxLength: limit,
        maxLines: lines,
        keyboardType: keyboard,
        decoration: InputDecoration(
          labelText: label,
          border: const OutlineInputBorder(),
          counterText: '',
        ),
        validator: (value) {
          final text = value?.trim() ?? '';
          if (requiredField && text.isEmpty) return 'Required';
          if (label == 'Email' &&
              (!text.contains('@') || !text.contains('.'))) {
            return 'Enter a valid email';
          }
          return null;
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: !_sending,
      child: AlertDialog(
        backgroundColor: Colors.white,
        title: Text('Message ${widget.businessName}'),
        content: SizedBox(
          width: 440,
          child: SingleChildScrollView(
            child: Form(
              key: _form,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  _field(_name, 'Name', 120),
                  _field(
                    _email,
                    'Email',
                    254,
                    keyboard: TextInputType.emailAddress,
                  ),
                  _field(
                    _phone,
                    'Phone (optional)',
                    35,
                    requiredField: false,
                    keyboard: TextInputType.phone,
                  ),
                  _field(_message, 'Message', 5000, lines: 5),
                  if (_error != null)
                    Text(_error!, style: const TextStyle(color: Colors.red)),
                ],
              ),
            ),
          ),
        ),
        actions: [
          TextButton(
            onPressed: _sending ? null : () => Navigator.of(context).pop(),
            child: const Text('Cancel'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: Colors.black,
              foregroundColor: Colors.white,
            ),
            onPressed: _sending ? null : _submit,
            child: Text(_sending ? 'Sending...' : 'Send Message'),
          ),
        ],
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
      if (WidgetsBinding.instance.lifecycleState != AppLifecycleState.resumed) return;
      if (ModalRoute.of(context)?.isCurrent == false) return;
      if (_coverController.position.isScrollingNotifier.value) return;
      if (DateTime.now().difference(_lastCoverInteraction).inSeconds < 5) return;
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
    final covers = _strings(p['coverImages']);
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
                (constraints.maxWidth + 32) / (covers.isEmpty ? 3 : 3.85);
            return SizedBox(
              height: height + 46,
              child: Stack(
                clipBehavior: Clip.none,
                alignment: Alignment.topCenter,
                children: [
                  Positioned(
                    left: -16,
                    right: -16,
                    top: 0,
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
                      top: height / 2 - 15,
                      child: _arrow(
                        Icons.chevron_left,
                        () => _move(-1, covers.length),
                      ),
                    ),
                    Positioned(
                      right: 0,
                      top: height / 2 - 15,
                      child: _arrow(
                        Icons.chevron_right,
                        () => _move(1, covers.length),
                      ),
                    ),
                    Positioned(
                      left: 0,
                      top: height - 15,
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
                  Positioned(bottom: 0, child: widget.logo),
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
              onPressed: slug.isEmpty
                  ? null
                  : () async {
                      final sent = await showDialog<bool>(
                        context: context,
                        barrierDismissible: false,
                        builder: (_) => _QcMessageDialog(
                          slug: slug,
                          businessName: _text(p['businessName']),
                        ),
                      );
                      if (sent == true && context.mounted) {
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(
                            content: Text('Message sent successfully.'),
                          ),
                        );
                      }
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
