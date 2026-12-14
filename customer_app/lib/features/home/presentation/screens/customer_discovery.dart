import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../auth/providers/auth_provider.dart';
import '../../../auth/domain/auth_state.dart';
import '../../marketplace.dart';
import 'customer_inspiration_home.dart';
import 'marketplace_screens.dart' show CustomerNavigation;
import 'notification_inbox.dart';
import 'published_projects.dart';

/// Public discovery uses only the published content and service catalogue APIs.
class CustomerDiscovery extends ConsumerStatefulWidget {
  const CustomerDiscovery({super.key, this.section = 'Home'});
  final String section;
  @override
  ConsumerState<CustomerDiscovery> createState() => _CustomerDiscoveryState();
}

class _CustomerDiscoveryState extends ConsumerState<CustomerDiscovery> {
  // Retained for later: enable only when public professional discovery is wanted.
  static const _showProfessionals = false;
  // Service ordering is separate from discovering individual subcontractors.
  static const _showServices = true;
  String query = '';
  @override
  Widget build(BuildContext context) {
    final feed = widget.section == 'Home'
        ? const AsyncData<List<Map<String, dynamic>>>([])
        : ref.watch(homeContentProvider);
    final services = _showServices && widget.section == 'Home'
        ? ref.watch(serviceDetailsProvider)
        : const AsyncData<List<Map<String, dynamic>>>([]);
    final home = widget.section == 'Home';
    final signedIn = ref
        .watch(authProvider)
        .maybeWhen(
          authenticated: (u) => u.role == 'customer',
          orElse: () => false,
        );
    final items = (feed.value ?? <Map<String, dynamic>>[])
        .where(
          (item) =>
              (widget.section != 'Stories' || item['kind'] == 'blog') &&
              (widget.section != 'Ideas' || item['kind'] == 'idea') &&
              '${item['title']} ${item['caption']}'.toLowerCase().contains(
                query.toLowerCase(),
              ),
        )
        .toList();
    return Theme(
      data: ThemeData(
        brightness: Brightness.light,
        fontFamily: 'NunitoSans',
        scaffoldBackgroundColor: Colors.white,
        colorScheme: ColorScheme.fromSeed(
          seedColor: const Color(0xFF81D73F),
          brightness: Brightness.light,
          surface: Colors.white,
        ),
        appBarTheme: const AppBarTheme(
          backgroundColor: Colors.white,
          foregroundColor: Color(0xFF202820),
          surfaceTintColor: Colors.transparent,
        ),
        cardTheme: CardThemeData(
          color: Colors.white,
          surfaceTintColor: Colors.transparent,
          elevation: 0,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
            side: const BorderSide(color: Color(0xFFE3E7E0)),
          ),
        ),
        inputDecorationTheme: const InputDecorationTheme(
          fillColor: Color(0xFFF4F6F2),
        ),
        useMaterial3: true,
      ),
      child: Scaffold(
        appBar: AppBar(
          title: Text(
            home ? 'Quality Copilot' : widget.section,
            style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
          ),
          actions: [
            const NotificationInboxBell(),
            if (!signedIn)
              TextButton(
                onPressed: () => context.push('/login'),
                child: const Text('Sign in'),
              ),
            if (signedIn)
              IconButton(
                tooltip: 'My orders',
                onPressed: () => context.push('/bookings'),
                icon: const Icon(Icons.receipt_long_outlined),
              ),
          ],
        ),
        bottomNavigationBar: const CustomerNavigation(index: 0),
        body: RefreshIndicator(
          onRefresh: () async {
            if (home) {
              ref.invalidate(serviceDetailsProvider);
              ref.invalidate(serviceCatalogProvider);
              ref.invalidate(publishedCatalogProvider);
              await ref.read(publishedCatalogProvider.future);
            } else {
              ref.invalidate(homeContentProvider);
              await ref.read(homeContentProvider.future);
            }
          },
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 1180),
              child: CustomScrollView(
                physics: const AlwaysScrollableScrollPhysics(),
                slivers: [
                  SliverPadding(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 20,
                      vertical: 16,
                    ),
                    sliver: SliverToBoxAdapter(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          TextField(
                            onChanged: (value) => setState(() => query = value),
                            decoration: InputDecoration(
                              hintText: 'Search ideas, photos and stories',
                              prefixIcon: const Icon(Icons.search),
                              filled: true,
                              border: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(8),
                                borderSide: BorderSide.none,
                              ),
                            ),
                          ),
                          const SizedBox(height: 24),
                          if (home) ...[
                            Row(
                              children: [
                                _shortcut(
                                  'Ideas',
                                  Icons.photo_library,
                                  '/ideas',
                                ),
                                if (_showProfessionals)
                                  _shortcut(
                                    'Pros',
                                    Icons.home_repair_service,
                                    '/service-search',
                                  ),
                                _shortcut(
                                  'Stories',
                                  Icons.menu_book,
                                  '/stories',
                                ),
                                _shortcut(
                                  'My orders',
                                  Icons.receipt_long,
                                  '/bookings',
                                ),
                              ],
                            ),
                            const SizedBox(height: 30),
                            if (_showServices) ...[
                              Row(
                                children: [
                                  const Expanded(
                                    child: Text(
                                      'Find services',
                                      style: TextStyle(
                                        fontSize: 21,
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                  ),
                                  TextButton(
                                    onPressed: () =>
                                        context.push('/service-search'),
                                    child: const Text('See all ›'),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 12),
                              if (services.isLoading && !services.hasValue)
                                const LinearProgressIndicator()
                              else if (services.hasError && !services.hasValue)
                                TextButton(
                                  onPressed: () =>
                                      ref.invalidate(serviceDetailsProvider),
                                  child: const Text('Retry services'),
                                )
                              else if (services.value?.isEmpty ?? true)
                                const Text(
                                  'Services will appear here when published.',
                                )
                              else
                                SizedBox(
                                  height: 220,
                                  child: ListView.separated(
                                    scrollDirection: Axis.horizontal,
                                    itemCount: services.value!.length,
                                    separatorBuilder: (_, _) =>
                                        const SizedBox(width: 14),
                                    itemBuilder: (_, index) {
                                      final service = services.value![index];
                                      return SizedBox(
                                        width: 215,
                                        child: Card(
                                          clipBehavior: Clip.antiAlias,
                                          margin: EdgeInsets.zero,
                                          child: InkWell(
                                            onTap: () => context.push(
                                              '/request-service/${service['id']}',
                                            ),
                                            child: Column(
                                              crossAxisAlignment:
                                                  CrossAxisAlignment.stretch,
                                              children: [
                                                SizedBox(
                                                  height: 145,
                                                  child: HomePicture(
                                                    url:
                                                        service['imageUrl']
                                                            ?.toString() ??
                                                        '',
                                                    label:
                                                        service['title']
                                                            ?.toString() ??
                                                        'Home service',
                                                  ),
                                                ),
                                                Expanded(
                                                  child: Padding(
                                                    padding:
                                                        const EdgeInsets.all(
                                                          12,
                                                        ),
                                                    child: Text(
                                                      service['title']
                                                              ?.toString() ??
                                                          '',
                                                      style: const TextStyle(
                                                        fontSize: 16,
                                                        fontWeight:
                                                            FontWeight.w600,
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
                                ),
                            ],
                            const SizedBox(height: 32),
                            Row(
                              children: [
                                const Expanded(
                                  child: Text(
                                    'Projects & inspiration',
                                    style: TextStyle(
                                      fontSize: 21,
                                      fontWeight: FontWeight.w700,
                                    ),
                                  ),
                                ),
                                TextButton(
                                  onPressed: () => context.push('/ideas'),
                                  child: const Text('Browse categories ›'),
                                ),
                              ],
                            ),
                          ],
                          if (!home) ...[
                            if (feed.isLoading)
                              const Padding(
                                padding: EdgeInsets.all(40),
                                child: Center(
                                  child: CircularProgressIndicator(),
                                ),
                              )
                            else if (feed.hasError)
                              TextButton(
                                onPressed: () =>
                                    ref.invalidate(homeContentProvider),
                                child: const Text(
                                  'Could not load inspiration. Retry',
                                ),
                              )
                            else if (items.isEmpty)
                              Padding(
                                padding: const EdgeInsets.symmetric(
                                  vertical: 40,
                                ),
                                child: Text(
                                  query.isEmpty
                                      ? 'New inspiration will appear here when published.'
                                      : 'No matching ideas. Try another search.',
                                ),
                              )
                            else if (widget.section == 'Ideas')
                              LayoutBuilder(
                                builder: (_, constraints) => GridView.builder(
                                  shrinkWrap: true,
                                  physics: const NeverScrollableScrollPhysics(),
                                  gridDelegate:
                                      SliverGridDelegateWithFixedCrossAxisCount(
                                        crossAxisCount:
                                            constraints.maxWidth > 800 ? 4 : 2,
                                        crossAxisSpacing: 16,
                                        mainAxisSpacing: 16,
                                        childAspectRatio: .8,
                                      ),
                                  itemCount: items.length,
                                  itemBuilder: (_, index) {
                                    final item = items[index];
                                    final media = (item['media'] as List? ?? [])
                                        .whereType<Map>()
                                        .toList();
                                    return Card(
                                      margin: EdgeInsets.zero,
                                      clipBehavior: Clip.antiAlias,
                                      child: InkWell(
                                        onTap: () => context.push(
                                          '/home-post/${item['id']}',
                                        ),
                                        child: Column(
                                          crossAxisAlignment:
                                              CrossAxisAlignment.stretch,
                                          children: [
                                            Expanded(
                                              child: HomePicture(
                                                url:
                                                    (media.isNotEmpty
                                                            ? media.first['url']
                                                            : item['coverUrl'])
                                                        ?.toString() ??
                                                    '',
                                                label: item['title'].toString(),
                                              ),
                                            ),
                                            Padding(
                                              padding: const EdgeInsets.all(14),
                                              child: Text(
                                                item['title'].toString(),
                                                maxLines: 2,
                                                overflow: TextOverflow.ellipsis,
                                                style: const TextStyle(
                                                  fontSize: 16,
                                                ),
                                              ),
                                            ),
                                          ],
                                        ),
                                      ),
                                    );
                                  },
                                ),
                              )
                            else
                              for (final item in items)
                                Padding(
                                  padding: const EdgeInsets.only(
                                    top: 16,
                                    bottom: 24,
                                  ),
                                  child: item['kind'] == 'idea'
                                      ? HomePhotoCollection(
                                          key: ValueKey(item['id']),
                                          item: item,
                                        )
                                      : HomeBlogCard(item: item),
                                ),
                          ],
                        ],
                      ),
                    ),
                  ),
                  if (home) PublishedProjectFeedSliver(query: query),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _shortcut(String title, IconData icon, String route) => Expanded(
    child: InkWell(
      onTap: () => context.push(route),
      borderRadius: BorderRadius.circular(8),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 12),
        child: Column(
          children: [
            Icon(icon, size: 29),
            const SizedBox(height: 10),
            Text(title, style: const TextStyle(fontSize: 13)),
          ],
        ),
      ),
    ),
  );
}
