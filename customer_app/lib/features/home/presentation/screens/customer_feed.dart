import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../marketplace.dart';
import 'customer_inspiration_home.dart';
import 'marketplace_screens.dart' show CustomerNavigation;
import 'customer_project_feed.dart';
import '../../../../core/network/api_client.dart';
import 'customer_recent_pros.dart';

const customerFeedInk = Color(0xFF222824);
const customerFeedHeading = TextStyle(
  fontSize: 18,
  height: 1.3,
  fontWeight: FontWeight.w700,
  color: customerFeedInk,
);

ThemeData customerFeedTheme() => ThemeData(
  useMaterial3: true,
  fontFamily: 'NunitoSans',
  brightness: Brightness.light,
  scaffoldBackgroundColor: Colors.white,
  colorScheme: ColorScheme.fromSeed(
    seedColor: const Color(0xFF315D32),
    surface: Colors.white,
  ),
  textTheme: const TextTheme(
    bodyMedium: TextStyle(fontSize: 14, height: 1.45, color: customerFeedInk),
  ),
  appBarTheme: const AppBarTheme(
    backgroundColor: Colors.white,
    surfaceTintColor: Colors.transparent,
    foregroundColor: customerFeedInk,
  ),
);

class CustomerFeed extends ConsumerStatefulWidget {
  const CustomerFeed({super.key});
  @override
  ConsumerState<CustomerFeed> createState() => _CustomerFeedState();
}

class _CustomerFeedState extends ConsumerState<CustomerFeed> {
  String query = '';
  final _scroll = ScrollController();
  final List<Map<String, dynamic>> _extra = [];
  Map<String, dynamic>? _base;
  int _nextPage = 1, _generation = 0;
  bool _more = false, _loadingMore = false;
  String? _moreError;

  @override
  void initState() {
    super.initState();
    _scroll.addListener(() {
      if (_scroll.position.extentAfter < 450 && _moreError == null) _loadMore();
    });
  }

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  Future<void> _loadMore() async {
    if (!_more || _loadingMore) return;
    final generation = _generation;
    setState(() {
      _loadingMore = true;
      _moreError = null;
    });
    try {
      final response = await ref
          .read(apiClientProvider)
          .get(
            '/home-content/project-feed',
            queryParameters: {'page': _nextPage},
          );
      if (!mounted || generation != _generation) return;
      final page = Map<String, dynamic>.from(response.data as Map);
      setState(() {
        _extra.addAll(
          (page['items'] as List? ?? []).whereType<Map>().map(
            (row) => Map<String, dynamic>.from(row),
          ),
        );
        _nextPage++;
        _more = page['hasMore'] == true;
        _loadingMore = false;
      });
    } catch (_) {
      if (mounted && generation == _generation)
        setState(() {
          _moreError = 'Could not load more projects. Tap to retry.';
          _loadingMore = false;
        });
    }
  }

  @override
  Widget build(BuildContext context) {
    final feed = ref.watch(customerProjectFeedProvider);
    if (feed.hasValue && !identical(feed.value, _base)) {
      _base = feed.value;
      _generation++;
      _extra.clear();
      _nextPage = 1;
      _more = feed.value?['hasMore'] == true;
      _loadingMore = false;
      _moreError = null;
    }
    final services = ref.watch(serviceDetailsProvider);
    final recent = ref.watch(recentCustomerProsProvider);
    bool matches(Map item) {
      final project = item['project'] as Map?;
      final contractor = project?['contractor'] as Map?;
      return [
            item['title'],
            item['caption'],
            project?['name'],
            contractor?['name'],
          ]
          .whereType<String>()
          .join(' ')
          .toLowerCase()
          .contains(query.trim().toLowerCase());
    }

    final posts = [
      ...(feed.value?['items'] as List? ?? []).whereType<Map>().map(
        (row) => Map<String, dynamic>.from(row),
      ),
      ..._extra,
    ].where(matches).toList();
    return Theme(
      data: customerFeedTheme(),
      child: Scaffold(
        backgroundColor: Colors.white,
        bottomNavigationBar: const CustomerNavigation(index: 0),
        body: SafeArea(
          bottom: false,
          child: RefreshIndicator(
            onRefresh: () async {
              _generation++;
              _extra.clear();
              _base = null;
              _more = false;
              _loadingMore = false;
              ref.invalidate(customerProjectFeedProvider);
              ref.invalidate(serviceDetailsProvider);
              await Future.wait([
                ref
                    .read(customerProjectFeedProvider.future)
                    .then((_) {}, onError: (_) {}),
                ref
                    .read(serviceDetailsProvider.future)
                    .then((_) {}, onError: (_) {}),
              ]);
            },
            child: CustomScrollView(
              controller: _scroll,
              physics: const AlwaysScrollableScrollPhysics(),
              slivers: [
                SliverAppBar(
                  pinned: true,
                  automaticallyImplyLeading: false,
                  toolbarHeight: 60,
                  titleSpacing: 16,
                  title: SizedBox(
                    height: 42,
                    child: TextField(
                      onChanged: (value) => setState(() => query = value),
                      textInputAction: TextInputAction.search,
                      style: const TextStyle(fontSize: 15),
                      decoration: InputDecoration(
                        hintText: 'Search QualityCopilot',
                        prefixIcon: const Icon(Icons.search, size: 23),
                        contentPadding: const EdgeInsets.symmetric(
                          horizontal: 12,
                          vertical: 8,
                        ),
                        filled: true,
                        fillColor: const Color(0xFFF2F3F0),
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(5),
                          borderSide: BorderSide.none,
                        ),
                      ),
                    ),
                  ),
                  bottom: PreferredSize(
                    preferredSize: const Size.fromHeight(72),
                    child: Row(
                      children: [
                        _shortcut(
                          'Ideas',
                          Icons.photo_library_outlined,
                          '/ideas',
                        ),
                        _shortcut('Pros', Icons.engineering_outlined, '/pros'),
                        _shortcut('Shop', Icons.shopping_bag_outlined, '/shop'),
                        _shortcut(
                          'Training',
                          Icons.school_outlined,
                          '/training',
                        ),
                      ],
                    ),
                  ),
                ),
                if (query.trim().isEmpty)
                  SliverToBoxAdapter(
                    child: Column(
                      children: [
                        CustomerFeedTitle(
                          title: 'Find professionals',
                          action: 'See all',
                          onTap: () => context.push('/pros'),
                        ),
                        if (services.hasValue && services.value!.isNotEmpty)
                          SizedBox(
                            height: 130,
                            child: ListView.separated(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 12,
                              ),
                              scrollDirection: Axis.horizontal,
                              itemCount: services.value!.length,
                              separatorBuilder: (_, _) =>
                                  const SizedBox(width: 14),
                              itemBuilder: (context, index) {
                                final service = services.value![index];
                                final title =
                                    service['title']?.toString() ?? '';
                                return SizedBox(
                                  width: 154,
                                  child: Material(
                                    color: const Color(0xFFF6F7F4),
                                    child: InkWell(
                                      onTap: () => context.push(
                                        Uri(
                                          path: '/pros/results',
                                          queryParameters: {
                                            'service': service['id'].toString(),
                                          },
                                        ).toString(),
                                      ),
                                      child: Column(
                                        crossAxisAlignment:
                                            CrossAxisAlignment.stretch,
                                        children: [
                                          SizedBox(
                                            height: 86,
                                            child: HomePicture(
                                              url:
                                                  service['imageUrl']
                                                      ?.toString() ??
                                                  '',
                                              label: title,
                                            ),
                                          ),
                                          Expanded(
                                            child: Center(
                                              child: Padding(
                                                padding:
                                                    const EdgeInsets.symmetric(
                                                      horizontal: 8,
                                                    ),
                                                child: Text(
                                                  title,
                                                  maxLines: 2,
                                                  overflow:
                                                      TextOverflow.ellipsis,
                                                  textAlign: TextAlign.center,
                                                  style: const TextStyle(
                                                    fontSize: 14,
                                                    height: 1.2,
                                                  ),
                                                ),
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
                          )
                        else
                          _status(
                            services,
                            'services',
                            () => ref.invalidate(serviceDetailsProvider),
                          ),
                        const CustomerFeedDivider(),
                      ],
                    ),
                  ),
                SliverList.builder(
                  itemCount: posts.length,
                  itemBuilder: (_, index) => Column(
                    children: [
                      if (posts[index]['kind'] == 'idea')
                        HomePhotoCollection(
                          key: ValueKey(posts[index]['id']),
                          item: posts[index],
                          feedLayout: true,
                        )
                      else
                        HomeBlogCard(item: posts[index], feedLayout: true),
                      const CustomerFeedDivider(),
                      if (index == 0 && recent.isNotEmpty) _recentPros(recent),
                    ],
                  ),
                ),
                if (feed.isLoading)
                  const SliverToBoxAdapter(
                    child: Padding(
                      padding: EdgeInsets.all(24),
                      child: Center(child: CircularProgressIndicator()),
                    ),
                  ),
                if (feed.hasError)
                  SliverToBoxAdapter(
                    child: _status(
                      feed,
                      'photo collections',
                      () => ref.invalidate(customerProjectFeedProvider),
                    ),
                  ),
                if (_more)
                  SliverToBoxAdapter(
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: _loadingMore
                          ? const Center(child: CircularProgressIndicator())
                          : TextButton(
                              onPressed: _loadMore,
                              child: Text(_moreError ?? 'Load more projects'),
                            ),
                    ),
                  ),
                if (!feed.isLoading && !feed.hasError && posts.isEmpty)
                  SliverToBoxAdapter(
                    child: Padding(
                      padding: const EdgeInsets.all(24),
                      child: Text(
                        query.isEmpty
                            ? 'Photo collections will appear here when published.'
                            : 'No matching photos or projects. Try another search.',
                      ),
                    ),
                  ),
                const SliverToBoxAdapter(child: SizedBox(height: 16)),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _shortcut(String title, IconData icon, String route) => Expanded(
    child: InkWell(
      onTap: () => context.push(route),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 10),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 25, color: customerFeedInk),
            const SizedBox(height: 5),
            Text(
              title,
              style: const TextStyle(
                fontSize: 13,
                height: 1.3,
                color: customerFeedInk,
              ),
            ),
          ],
        ),
      ),
    ),
  );

  Widget _recentPros(List<Map<String, dynamic>> professionals) => Column(
    children: [
      const CustomerFeedTitle(title: 'Recently viewed professionals'),
      SizedBox(
        height: 250,
        child: ListView.separated(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.symmetric(horizontal: 12),
          itemCount: professionals.length,
          separatorBuilder: (_, _) => const SizedBox(width: 16),
          itemBuilder: (context, index) {
            final pro = professionals[index];
            final covers = pro['coverImages'] as List? ?? [];
            final slug = Uri.encodeComponent(pro['slug'].toString());
            final name = pro['businessName']?.toString() ?? '';
            final ratings = (pro['reviews'] as List? ?? [])
                .whereType<Map>()
                .map((item) => item['rating'])
                .whereType<num>()
                .toList();
            return SizedBox(
              width: 190,
              child: Material(
                color: const Color(0xFFF6F7F4),
                child: InkWell(
                  onTap: () => context.push('/pros/profile/$slug'),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      SizedBox(
                        height: 132,
                        child: HomePicture(
                          url: covers.isEmpty
                              ? ''
                              : '/api/public-contractors/$slug/media/${covers.first}',
                          label: name,
                        ),
                      ),
                      Padding(
                        padding: const EdgeInsets.all(12),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              name,
                              maxLines: 2,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontSize: 14,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                            if (ratings.isNotEmpty)
                              Text(
                                '★ ${(ratings.reduce((a, b) => a + b) / ratings.length).toStringAsFixed(1)} · ${ratings.length} reviews',
                                style: const TextStyle(fontSize: 12),
                              ),
                            if ((pro['address']?.toString() ?? '').isNotEmpty)
                              Text(
                                pro['address'].toString(),
                                maxLines: 2,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(fontSize: 12),
                              ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            );
          },
        ),
      ),
      const CustomerFeedDivider(),
    ],
  );

  Widget _status(AsyncValue value, String label, VoidCallback retry) => Padding(
    padding: const EdgeInsets.all(16),
    child: value.isLoading
        ? const LinearProgressIndicator()
        : value.hasError
        ? TextButton(onPressed: retry, child: Text('Retry $label'))
        : Text('Published $label will appear here.'),
  );
}

class CustomerFeedTitle extends StatelessWidget {
  const CustomerFeedTitle({
    super.key,
    required this.title,
    this.action,
    this.onTap,
  });
  final String title;
  final String? action;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(16, 16, 12, 14),
    child: Row(
      children: [
        Expanded(child: Text(title, style: customerFeedHeading)),
        if (action != null)
          TextButton(
            onPressed: onTap,
            child: Text('$action ›', style: const TextStyle(fontSize: 14)),
          ),
      ],
    ),
  );
}

class CustomerFeedDivider extends StatelessWidget {
  const CustomerFeedDivider({super.key});
  @override
  Widget build(BuildContext context) =>
      const SizedBox(height: 16, child: ColoredBox(color: Color(0xFFF1F2EF)));
}
