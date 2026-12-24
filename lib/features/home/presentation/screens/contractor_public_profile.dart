import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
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
  const _ProfilePage({required this.profile});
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
  String? selectedId;
  String query = '';
  bool searching = false;
  final controller = TextEditingController();

  String name(Map item) => item['name']?.toString() ?? '';
  String id(Map item) => item['id']?.toString() ?? '';

  @override
  void dispose() {
    controller.dispose();
    super.dispose();
  }

  void select(Map item) {
    FocusScope.of(context).unfocus();
    controller.clear();
    setState(() {
      selectedId = id(item);
      query = '';
      searching = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    final lists = widget.lists;
    if (lists.isEmpty) return const SizedBox.shrink();

    final selected = lists.firstWhere(
      (item) => id(item) == selectedId,
      orElse: () => lists.first,
    );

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
            hintText: 'Search collections',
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
            fillColor: const Color(0xfff3f3f3),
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
                    child: Text('No matching collections'),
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
        const SizedBox(height: 14),
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: Row(
            children: [
              for (final item in lists)
                Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: ChoiceChip(
                    label: Text(name(item)),
                    selected: id(item) == id(selected),
                    showCheckmark: false,
                    onSelected: (_) => select(item),
                  ),
                ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        widget.preview(selected),
      ],
    );
  }
}

class _ProfilePageState extends State<_ProfilePage> {
  final _keys = <String, GlobalKey>{};
  bool _expanded = false;
  bool _videos = false;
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
      border: Border(bottom: BorderSide(color: _line)),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (title.isNotEmpty) ...[
          Text(
            title,
            style: const TextStyle(
              fontSize: 20,
              fontWeight: FontWeight.w700,
              letterSpacing: -.4,
            ),
          ),
          const SizedBox(height: 14),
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
    return _ProfileCollectionTabs(lists: lists, preview: _listPreview);
  }

  Widget _listPreview(Map list) {
    final ids = _strings(list['projectIds']).toSet();
    final projects = _records(p['projects'])
        .where((project) => ids.contains(project['id']))
        .toList();
    final images = <String>{
      for (final project in projects) ...[
        if (_text(project['cover']).isNotEmpty) _text(project['cover']),
        ..._strings(project['images']),
      ],
    }.take(4).toList();
    if (projects.isEmpty) return const SizedBox.shrink();
    final url = _websitePath(
      '/${Uri.encodeComponent(_text(p['slug']))}/lists/${Uri.encodeComponent(_text(list['id']))}',
    );
    return Padding(
      padding: const EdgeInsets.only(bottom: 22),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  _text(list['name']),
                  style: const TextStyle(
                    fontSize: 17,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              TextButton(
                onPressed: () => _open(url),
                child: const Text('View all ›'),
              ),
            ],
          ),
          if (images.isNotEmpty)
            Row(
              children: [
                for (final image in images)
                  Expanded(
                    child: Padding(
                      padding: const EdgeInsets.only(right: 4),
                      child: InkWell(
                        onTap: () => _open(url),
                        child: AspectRatio(
                          aspectRatio: 1,
                          child: _image(image),
                        ),
                      ),
                    ),
                  ),
              ],
            ),
        ],
      ),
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
                      onPressed: () => _open(_videoUrl(id)),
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

  Future<void> _projectGallery(
    String title,
    List<String> images,
    List<String> videos,
  ) => showDialog<void>(
    context: context,
    builder: (dialogContext) => Dialog.fullscreen(
      backgroundColor: Colors.white,
      child: Column(
        children: [
          AppBar(
            backgroundColor: Colors.white,
            foregroundColor: _ink,
            title: Text(title),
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
                '${images.length} Photos',
                style: const TextStyle(color: _muted, fontSize: 14),
              ),
            ),
          ),
          Expanded(
            child: GridView.builder(
              padding: const EdgeInsets.symmetric(horizontal: 4),
              gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                crossAxisCount: 2,
                mainAxisSpacing: 4,
                crossAxisSpacing: 4,
                childAspectRatio: 4 / 3,
              ),
              itemCount: images.length + videos.length,
              itemBuilder: (context, index) {
                if (index >= images.length) {
                  return Material(
                    color: _soft,
                    child: InkWell(
                      onTap: () =>
                          _open(_videoUrl(videos[index - images.length])),
                      child: const Center(
                        child: Icon(Icons.play_circle_outline, size: 48),
                      ),
                    ),
                  );
                }
                return InkWell(
                  onTap: () => _gallery(title, [
                    images[index],
                    ...images.where((id) => id != images[index]),
                  ], videos),
                  child: Stack(
                    fit: StackFit.expand,
                    children: [
                      _image(images[index]),
                      Positioned(
                        top: 8,
                        right: 8,
                        child: Material(
                          color: Colors.white,
                          shape: const CircleBorder(),
                          child: IconButton(
                            tooltip: 'Save photo',
                            icon: const Icon(Icons.favorite_border),
                            onPressed: () {
                              ScaffoldMessenger.of(this.context).showSnackBar(
                                const SnackBar(
                                  content: Text('Photo saving is coming soon.'),
                                ),
                              );
                            },
                          ),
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
                        borderRadius: BorderRadius.circular(12),
                        child: AspectRatio(
                          aspectRatio: 1.4,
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
        if (tag.isNotEmpty) tags.putIfAbsent(tag.toLowerCase(), () => tag);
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
                color: const Color(0xFFF7F8F6),
                border: Border.all(color: _line),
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

  Widget _ratingStars(num rating) => Row(
    mainAxisSize: MainAxisSize.min,
    children: List.generate(5, (index) {
      final value = rating - index;
      return Icon(
        value >= 1
            ? Icons.star
            : value >= 0.5
            ? Icons.star_half
            : Icons.star_border,
        size: 19,
        color: const Color(0xFFA86900),
      );
    }),
  );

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
      width: 124,
      height: 124,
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

  @override
  Widget build(BuildContext context) {
    final stats = p['stats'] is Map ? p['stats'] as Map : {};
    final covers = _strings(p['coverImages']);
    final services = _strings(p['services']);
    final areas = _strings(p['areas']);
    final credentials = _records(p['credentials']);
    final books = _records(p['ideabooks']);
    final reviews = _records(p['reviews']);
    final materials = _records(p['materials']);
    final lists = _records(p['listCategories']);
    final ratings = reviews
        .map((review) => review['rating'])
        .whereType<num>()
        .where((rating) => rating >= 1 && rating <= 5)
        .toList();
    final averageRating = ratings.isEmpty
        ? 0.0
        : ratings.reduce((a, b) => a + b) / ratings.length;
    final sections = <String, String>{
      if (_text(p['about']).isNotEmpty) 'about': 'About Us',
      'projects': 'Projects',
      if (materials.isNotEmpty || p['materialsUnavailable'] == true)
        'materials': 'Materials',
      if (lists.isNotEmpty) 'lists': 'Lists',
      'business': 'Business',
      if (services.isNotEmpty) 'services': 'Services',
      if (areas.isNotEmpty) 'areas': 'Areas',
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
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                LayoutBuilder(
                  builder: (context, constraints) {
                    final coverWidth = constraints.maxWidth + 32;
                    final coverHeight = coverWidth / (covers.isEmpty ? 3 : 3.8);
                    return Column(
                      children: [
                        SizedBox(
                          height: coverHeight + 40,
                          child: Stack(
                            clipBehavior: Clip.none,
                            alignment: Alignment.topCenter,
                            children: [
                              Positioned(
                                left: -16,
                                right: -16,
                                top: 0,
                                height: coverHeight,
                                child: covers.isEmpty
                                    ? const DecoratedBox(
                                        decoration: BoxDecoration(
                                          gradient: LinearGradient(
                                            colors: [_soft, Color(0xFFF7F8F6)],
                                          ),
                                        ),
                                      )
                                    : PageView(
                                        children: covers.map(_image).toList(),
                                      ),
                              ),
                              Positioned(bottom: 0, child: _logo()),
                            ],
                          ),
                        ),
                        const SizedBox(height: 14),
                        Text(
                          name,
                          textAlign: TextAlign.center,
                          style: const TextStyle(
                            fontSize: 24,
                            height: 1.14,
                            fontWeight: FontWeight.w700,
                            letterSpacing: -.72,
                          ),
                        ),
                        const SizedBox(height: 6),
                        Wrap(
                          alignment: WrapAlignment.center,
                          spacing: 6,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          children: [
                            _ratingStars(averageRating),
                            Text(
                              '${ratings.isEmpty ? "No ratings yet" : averageRating.toStringAsFixed(1)} (${reviews.length} reviews)',
                              style: const TextStyle(
                                fontSize: 13,
                                color: _muted,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 6),
                        Text(
                          '${stats['totalProjects'] ?? 0} Projects · ${materials.length} Materials · ${stats['totalFollowers'] ?? 0} Followers',
                          textAlign: TextAlign.center,
                          style: const TextStyle(fontSize: 13, color: _muted),
                        ),
                        if (_strings(p['mainServices']).isNotEmpty)
                          Padding(
                            padding: const EdgeInsets.only(top: 6),
                            child: Text(
                              _strings(p['mainServices']).join(' · '),
                              textAlign: TextAlign.center,
                              style: const TextStyle(
                                fontSize: 13,
                                color: _forest,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ),
                        const SizedBox(height: 16),
                      ],
                    );
                  },
                ),
                Wrap(
                  alignment: WrapAlignment.center,
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    OutlinedButton.icon(
                      onPressed: () async {
                        const site = String.fromEnvironment(
                          'EDEN_WEBSITE_URL',
                          defaultValue: 'https://qualitycopilot.ca',
                        );
                        await Clipboard.setData(
                          ClipboardData(
                            text:
                                '${site.replaceAll(RegExp(r'/+$'), '')}/${p['slug']}',
                          ),
                        );
                        if (context.mounted) {
                          ScaffoldMessenger.of(context).showSnackBar(
                            const SnackBar(
                              content: Text('Profile link copied.'),
                            ),
                          );
                        }
                      },
                      icon: const Icon(Icons.share_outlined, size: 16),
                      label: const Text('Share'),
                    ),
                    if (_text(p['website']).isNotEmpty)
                      OutlinedButton(
                        onPressed: () => _open(_text(p['website'])),
                        child: const Text('Website ↗'),
                      ),
                    if (_text(p['phone']).isNotEmpty)
                      OutlinedButton(
                        onPressed: () => _open('tel:${p['phone']}'),
                        child: const Text('Call'),
                      ),
                  ],
                ),
                const SizedBox(height: 22),
                SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children: [
                      for (final section in sections.entries)
                        Padding(
                          padding: const EdgeInsets.only(right: 18),
                          child: TextButton(
                            onPressed: () {
                              final target = _keys[section.key]?.currentContext;
                              if (target != null) {
                                Scrollable.ensureVisible(
                                  target,
                                  duration: const Duration(milliseconds: 300),
                                );
                              }
                            },
                            child: Text(
                              section.value,
                              style: const TextStyle(
                                fontSize: 14,
                                fontWeight: FontWeight.w600,
                                color: _muted,
                              ),
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
                const Divider(height: 1, color: _line),
                for (final video
                    in _records(p['videos'])
                        .where(
                          (item) =>
                              _text(p['mainVideoId']).isNotEmpty &&
                              _text(item['id']) == _text(p['mainVideoId']) &&
                              (_text(item['file']).isNotEmpty ||
                                  _text(item['url']).isNotEmpty),
                        )
                        .take(1))
                  _section('main-video', '', [
                    AspectRatio(
                      aspectRatio: 16 / 9,
                      child: InkWell(
                        onTap: () {
                          final file = _text(video['file']);
                          _open(
                            file.isNotEmpty
                                ? _videoUrl(file)
                                : _text(video['url']),
                          );
                        },
                        child: Stack(
                          fit: StackFit.expand,
                          children: [
                            const ColoredBox(color: Colors.black),
                            if (_text(video['thumbnail']).isNotEmpty)
                              Image.network(
                                _media(_text(video['thumbnail'])),
                                fit: BoxFit.cover,
                                errorBuilder: (_, _, _) =>
                                    const SizedBox.shrink(),
                              ),
                            const Center(
                              child: CircleAvatar(
                                radius: 28,
                                backgroundColor: Colors.black54,
                                child: Icon(
                                  Icons.play_arrow_rounded,
                                  color: Colors.white,
                                  size: 36,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 10),
                    Text(
                      _text(video['title']),
                      style: const TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ]),
                _section('projects', '', [
                  Row(
                    children: [
                      ChoiceChip(
                        label: Text(
                          '${_records(p['projects']).length} Projects',
                        ),
                        selected: !_videos,
                        onSelected: (_) => setState(() => _videos = false),
                      ),
                      const SizedBox(width: 8),
                      ChoiceChip(
                        label: Text('${_records(p['videos']).length} Videos'),
                        selected: _videos,
                        onSelected: (_) => setState(() => _videos = true),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  if (!_videos) _projectTags(),
                  _cards(
                    _records(p[_videos ? 'videos' : 'projects']),
                    videos: _videos,
                  ),
                ]),
                if (materials.isNotEmpty || p['materialsUnavailable'] == true)
                  _section('materials', '${materials.length} Materials', [
                    if (p['materialsUnavailable'] == true)
                      const Text('Materials are temporarily unavailable.'),
                    if (materials.isNotEmpty) _materialCards(materials),
                  ]),
                if (lists.isNotEmpty)
                  _section('lists', 'Lists', [_collectionTabs(lists)]),
                if (_text(p['about']).isNotEmpty)
                  _section('about', '', [
                    Text(
                      _text(p['about']),
                      maxLines: _expanded ? null : 3,
                      overflow: _expanded ? null : TextOverflow.ellipsis,
                    ),
                    TextButton(
                      onPressed: () => setState(() => _expanded = !_expanded),
                      child: Text(_expanded ? 'Read less' : 'Read more'),
                    ),
                  ]),
                _section('business', 'Business Details', [
                  _detail('Business Name', name),
                  _detail(
                    'Followers',
                    '${stats['totalFollowers'] ?? 0} Followers',
                  ),
                  if (_text(p['phone']).isNotEmpty)
                    _detail(
                      'Phone Number',
                      p['phone'],
                      url: 'tel:${p['phone']}',
                    ),
                  if (_records(p['socialLinks']).isNotEmpty)
                    Wrap(
                      spacing: 12,
                      children: [
                        for (final link in _records(p['socialLinks']))
                          TextButton(
                            onPressed: () => _open(_text(link['url'])),
                            child: Text(_text(link['label'])),
                          ),
                      ],
                    ),
                  if (_text(p['website']).isNotEmpty)
                    _detail('Website', p['website'], url: p['website']),
                  if (_text(p['address']).isNotEmpty)
                    _detail('Address', p['address']),
                ]),
                if (services.isNotEmpty)
                  _section('services', 'Services Provided', [
                    Wrap(
                      spacing: 24,
                      runSpacing: 8,
                      children: services.map((s) => Text(s)).toList(),
                    ),
                  ]),
                if (areas.isNotEmpty)
                  _section('areas', 'Areas Served', [
                    Wrap(
                      spacing: 24,
                      runSpacing: 8,
                      children: areas.map((s) => Text(s)).toList(),
                    ),
                  ]),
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
                _section('reviews', '${reviews.length} Reviews', [
                  _ratingStars(averageRating),
                  const SizedBox(height: 8),
                  if (reviews.isEmpty)
                    const Text(
                      'No published reviews yet.',
                      style: TextStyle(color: _muted),
                    ),
                  for (final review in reviews)
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.symmetric(vertical: 16),
                      decoration: const BoxDecoration(
                        border: Border(bottom: BorderSide(color: _line)),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            _text(review['reviewerName']),
                            style: const TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          if (review['rating'] is num)
                            _ratingStars(review['rating'] as num),
                          const SizedBox(height: 8),
                          Text(_text(review['message'])),
                          if (_text(review['businessReply']).isNotEmpty)
                            Container(
                              width: double.infinity,
                              margin: const EdgeInsets.only(top: 12),
                              padding: const EdgeInsets.all(12),
                              color: const Color(0xFFF7F8F6),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    'Response from $name',
                                    style: const TextStyle(
                                      fontWeight: FontWeight.w700,
                                    ),
                                  ),
                                  Text(_text(review['businessReply'])),
                                ],
                              ),
                            ),
                        ],
                      ),
                    ),
                ]),
                if (books.isNotEmpty)
                  _section('ideabooks', '${books.length} Ideabooks', [
                    _cards(books, ideabooks: true),
                  ]),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
