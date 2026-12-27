import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/config/app_config.dart';
import '../../../../core/network/api_client.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../auth/providers/auth_provider.dart';
import '../../../auth/domain/auth_state.dart';
import '../../marketplace.dart';
import 'marketplace_screens.dart';

final homeContentProvider = FutureProvider<List<Map<String, dynamic>>>((
  ref,
) async {
  final result = await ref.watch(apiClientProvider).get('/home-content');
  return (result.data as List)
      .map((row) => Map<String, dynamic>.from(row as Map))
      .toList();
});
final savedHomeProvider =
    FutureProvider.autoDispose<List<Map<String, dynamic>>>((ref) async {
      final signedIn = ref
          .watch(authProvider)
          .maybeWhen(
            authenticated: (u) => u.role == 'customer',
            orElse: () => false,
          );
      if (!signedIn) return [];
      final result = await ref.watch(apiClientProvider).get('/home-saved');
      return (result.data as List)
          .map((row) => Map<String, dynamic>.from(row as Map))
          .toList();
    });

class CustomerInspirationHome extends ConsumerWidget {
  const CustomerInspirationHome({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final feed = ref.watch(homeContentProvider);
    final services = ref.watch(serviceDetailsProvider);
    return MarketPage(
      title: 'Quality Copilot',
      dark: true,
      darkNavigation: const CustomerNavigation(index: 0),
      children: [
        const SizedBox(height: 4),
        Row(
          children: [
            Expanded(
              child: TextField(
                readOnly: true,
                onTap: () => context.push('/service-search'),
                decoration: const InputDecoration(
                  hintText: 'What service do you need?',
                  prefixIcon: Icon(Icons.search),
                ),
              ),
            ),
            const SizedBox(width: 8),
            IconButton(
              tooltip: 'Saved ideas',
              onPressed: () => context.push('/saved-ideas'),
              icon: const Icon(Icons.favorite_border),
            ),
          ],
        ),
        const SizedBox(height: 16),
        Row(
          children: [
            Expanded(
              child: Text(
                'Find Professionals',
                style: Theme.of(context).textTheme.titleLarge
                    ?.copyWith(fontWeight: FontWeight.w700),
              ),
            ),
            TextButton(
              onPressed: () => context.push('/service-search'),
              child: const Text('See all ›'),
            ),
          ],
        ),
        if (services.isLoading)
          const SizedBox(
            height: 180,
            child: Center(child: CircularProgressIndicator()),
          )
        else if (services.hasError)
          TextButton(
            onPressed: () => ref.invalidate(serviceDetailsProvider),
            child: const Text('Retry services'),
          )
        else if (services.value?.isEmpty == true)
          const Text('Services will appear here when available.')
        else
          _ProfessionalSlider(services: services.value ?? []),
        const SizedBox(height: 20),
        if (feed.isLoading)
          const SizedBox(
            height: 220,
            child: Center(child: CircularProgressIndicator()),
          )
        else if (feed.hasError)
          Column(
            children: [
              const Text('Home inspiration could not load. Please try again.'),
              TextButton(
                onPressed: () => ref.invalidate(homeContentProvider),
                child: const Text('Retry inspiration'),
              ),
            ],
          )
        else if (feed.value?.isEmpty == true)
          const Padding(
            padding: EdgeInsets.symmetric(vertical: 32),
            child: Text(
              'Fresh ideas and stories are on their way. Explore our services to get started.',
            ),
          )
        else
          for (final item in feed.value ?? <Map<String, dynamic>>[])
            Padding(
              padding: const EdgeInsets.only(bottom: 32),
              child: item['kind'] == 'idea'
                  ? HomePhotoCollection(key: ValueKey(item['id']), item: item)
                  : HomeBlogCard(item: item),
            ),
        TextButton(
          onPressed: () => context.push('/explore-services'),
          child: const Text('Explore all services'),
        ),
      ],
    );
  }
}

class HomePicture extends StatelessWidget {
  const HomePicture({
    super.key,
    required this.url,
    required this.label,
    this.fit = BoxFit.cover,
  });
  final String url, label;
  final BoxFit fit;
  @override
  Widget build(BuildContext context) {
    Widget placeholder() => ColoredBox(
      color: EdenDarkColors.accent.withValues(alpha: .10),
      child: Center(
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: FittedBox(
            fit: BoxFit.scaleDown,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(Icons.image_outlined, size: 36),
                const SizedBox(height: 10),
                SizedBox(
                  width: 160,
                  child: Text(
                    label,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    textAlign: TextAlign.center,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
    if (url.isEmpty) return placeholder();
    return Image.network(
      Uri.parse(AppConfig.apiBaseUrl).resolve(url).toString(),
      fit: fit,
      errorBuilder: (_, error, stack) => placeholder(),
      loadingBuilder: (_, child, progress) => progress == null
          ? child
          : ColoredBox(
              color: Theme.of(context).colorScheme.surface,
              child: const Center(child: CircularProgressIndicator()),
            ),
    );
  }
}

class _ProfessionalSlider extends StatefulWidget {
  const _ProfessionalSlider({required this.services});
  final List<Map<String, dynamic>> services;
  @override
  State<_ProfessionalSlider> createState() => _ProfessionalSliderState();
}

class _ProfessionalSliderState extends State<_ProfessionalSlider> {
  final controller = ScrollController();
  @override
  void dispose() {
    controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Column(
    children: [
      SizedBox(
        height: 206,
        child: ListView.separated(
          controller: controller,
          scrollDirection: Axis.horizontal,
          itemCount: widget.services.length,
          separatorBuilder: (_, index) => const SizedBox(width: 16),
          itemBuilder: (context, index) {
            final service = widget.services[index];
            return SizedBox(
              width: MediaQuery.sizeOf(context).width < 600 ? 176 : 220,
              child: Material(
                color: Theme.of(context).colorScheme.surface,
                borderRadius: BorderRadius.circular(12),
                clipBehavior: Clip.antiAlias,
                child: InkWell(
                  onTap: () => context.push(
                    '/request-service/${service['id']}',
                    extra: Service.fromId(
                      service['id'] as String,
                      title: service['title'] as String,
                    ),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      SizedBox(
                        height: 142,
                        child: HomePicture(
                          url: service['imageUrl'] as String? ?? '',
                          label: service['title'] as String,
                        ),
                      ),
                      Expanded(
                        child: Padding(
                          padding: const EdgeInsets.all(12),
                          child: Text(
                            service['title'] as String,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: Theme.of(context).textTheme.titleSmall,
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
      if (MediaQuery.sizeOf(context).width >= 800)
        Align(
          alignment: Alignment.centerRight,
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              IconButton(
                tooltip: 'Previous services',
                onPressed: () => controller.animateTo(
                  (controller.offset - 460).clamp(
                    0,
                    controller.position.maxScrollExtent,
                  ),
                  duration: const Duration(milliseconds: 300),
                  curve: Curves.easeOut,
                ),
                icon: const Icon(Icons.chevron_left),
              ),
              IconButton(
                tooltip: 'More services',
                onPressed: () => controller.animateTo(
                  (controller.offset + 460).clamp(
                    0,
                    controller.position.maxScrollExtent,
                  ),
                  duration: const Duration(milliseconds: 300),
                  curve: Curves.easeOut,
                ),
                icon: const Icon(Icons.chevron_right),
              ),
            ],
          ),
        ),
    ],
  );
}

class HomeSaveButton extends ConsumerStatefulWidget {
  const HomeSaveButton({
    super.key,
    required this.contentId,
    required this.mediaId,
  });
  final int contentId;
  final String mediaId;
  @override
  ConsumerState<HomeSaveButton> createState() => _HomeSaveButtonState();
}

class _HomeSaveButtonState extends ConsumerState<HomeSaveButton> {
  bool busy = false;
  @override
  Widget build(BuildContext context) {
    final saved = ref.watch(savedHomeProvider);
    final selected =
        saved.value?.any(
          (row) =>
              row['id'] == widget.contentId && row['mediaId'] == widget.mediaId,
        ) ??
        false;
    return Material(
      color: Theme.of(context).colorScheme.surface.withValues(alpha: .95),
      shape: const CircleBorder(),
      child: IconButton(
        tooltip: selected ? 'Remove from saved ideas' : 'Save idea',
        onPressed: busy || saved.isLoading
            ? null
            : () async {
                if (!ref
                    .read(authProvider)
                    .maybeWhen(
                      authenticated: (u) => u.role == 'customer',
                      orElse: () => false,
                    )) {
                  context.push('/login?from=%2Fsaved-ideas');
                  return;
                }
                if (saved.hasError) {
                  ref.invalidate(savedHomeProvider);
                  return;
                }
                setState(() => busy = true);
                try {
                  await ref
                      .read(apiClientProvider)
                      .post(
                        '/home-saved',
                        data: {
                          'contentId': widget.contentId,
                          'mediaId': widget.mediaId,
                          'saved': !selected,
                        },
                      );
                  ref.invalidate(savedHomeProvider);
                } catch (_) {
                  if (context.mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(
                        content: Text(
                          'Could not update saved ideas. Please try again.',
                        ),
                      ),
                    );
                  }
                } finally {
                  if (mounted) setState(() => busy = false);
                }
              },
        icon: busy
            ? const SizedBox(
                width: 20,
                height: 20,
                child: CircularProgressIndicator(strokeWidth: 2),
              )
            : Icon(
                selected ? Icons.favorite : Icons.favorite_border,
                color: EdenDarkColors.accentInk,
              ),
      ),
    );
  }
}

class HomePhotoCollection extends StatefulWidget {
  const HomePhotoCollection({
    super.key,
    required this.item,
    this.feedLayout = false,
  });
  final Map<String, dynamic> item;
  final bool feedLayout;
  @override
  State<HomePhotoCollection> createState() => _HomePhotoCollectionState();
}

class _HomePhotoCollectionState extends State<HomePhotoCollection> {
  int index = 0;
  final controller = PageController();
  @override
  void dispose() {
    controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final photos = (widget.item['media'] as List).cast<Map>();
    if (photos.isEmpty) return const SizedBox.shrink();
    final current = index.clamp(0, photos.length - 1);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: widget.feedLayout
              ? const EdgeInsets.fromLTRB(16, 16, 16, 16)
              : const EdgeInsets.only(bottom: 16),
          child: Text(
            widget.item['title'] as String,
            style: Theme.of(context).textTheme.titleLarge?.copyWith(
              fontWeight: FontWeight.w700,
              fontSize: widget.feedLayout ? 18 : null,
            ),
          ),
        ),
        LayoutBuilder(
          builder: (context, size) => ClipRRect(
            borderRadius: BorderRadius.circular(widget.feedLayout ? 0 : 12),
            child: SizedBox(
              height: (size.maxWidth * (widget.feedLayout ? 1 : 1.05))
                  .clamp(280, 540)
                  .toDouble(),
              child: Stack(
                children: [
                  PageView.builder(
                    controller: controller,
                    itemCount: photos.length,
                    onPageChanged: (value) => setState(() => index = value),
                    itemBuilder: (context, i) => InkWell(
                      onTap: () => context.push(
                        widget.item['project'] is Map
                            ? '/feed-project/${widget.item['id']}?photo=${Uri.encodeComponent(photos[i]['id'].toString())}'
                            : '/home-post/${widget.item['id']}',
                      ),
                      child: HomePicture(
                        url: photos[i]['url'] as String,
                        label:
                            photos[i]['caption'] as String? ??
                            widget.item['title'] as String,
                      ),
                    ),
                  ),
                  Positioned(
                    top: 16,
                    right: 16,
                    child: DecoratedBox(
                      decoration: BoxDecoration(
                        color: Theme.of(context).colorScheme.surface
                            .withValues(alpha: .95),
                        borderRadius: BorderRadius.circular(20),
                      ),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 12,
                          vertical: 6,
                        ),
                        child: Text('${current + 1}/${photos.length}'),
                      ),
                    ),
                  ),
                  Positioned(
                    bottom: 16,
                    right: 16,
                    child: HomeSaveButton(
                      key: ValueKey(photos[current]['id']),
                      contentId: widget.item['id'] as int,
                      mediaId: photos[current]['id'] as String,
                    ),
                  ),
                  if (MediaQuery.sizeOf(context).width >= 800) ...[
                    Positioned(
                      left: 8,
                      top: 220,
                      child: IconButton.filledTonal(
                        tooltip: 'Previous picture',
                        onPressed: current > 0
                            ? () => controller.previousPage(
                                duration: const Duration(milliseconds: 250),
                                curve: Curves.easeOut,
                              )
                            : null,
                        icon: const Icon(Icons.chevron_left),
                      ),
                    ),
                    Positioned(
                      right: 8,
                      top: 220,
                      child: IconButton.filledTonal(
                        tooltip: 'Next picture',
                        onPressed: current < photos.length - 1
                            ? () => controller.nextPage(
                                duration: const Duration(milliseconds: 250),
                                curve: Curves.easeOut,
                              )
                            : null,
                        icon: const Icon(Icons.chevron_right),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
        ),
        const SizedBox(height: 12),
        Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            for (var i = 0; i < photos.length; i++)
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 3),
                child: Container(
                  width: 6,
                  height: 6,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: i == current
                        ? EdenDarkColors.accentInk
                        : Theme.of(context).dividerColor,
                  ),
                ),
              ),
          ],
        ),
        const SizedBox(height: 12),
        Padding(
          padding: widget.feedLayout
              ? const EdgeInsets.fromLTRB(16, 0, 16, 16)
              : EdgeInsets.zero,
          child: Text(
            photos[current]['caption'] as String? ?? '',
            style: Theme.of(context).textTheme.bodyMedium,
          ),
        ),
        if ((widget.item['caption'] as String? ?? '').isNotEmpty)
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Text(
              widget.item['caption'] as String,
              style: Theme.of(context).textTheme.bodySmall,
            ),
          ),
        if (widget.item['project'] is Map)
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
            child: Align(
              alignment: Alignment.centerLeft,
              child: TextButton.icon(
                icon: const Icon(Icons.business_outlined, size: 19),
                onPressed: () => context.push(
                  '/pros/profile/${Uri.encodeComponent(widget.item['project']['contractor']['slug'].toString())}',
                ),
                label: Text(
                  widget.item['project']['contractor']['name'].toString(),
                  style: const TextStyle(fontSize: 13),
                ),
              ),
            ),
          ),
      ],
    );
  }
}

class HomeBlogCard extends StatelessWidget {
  const HomeBlogCard({super.key, required this.item, this.feedLayout = false});
  final Map<String, dynamic> item;
  final bool feedLayout;
  @override
  Widget build(BuildContext context) => Material(
    color: Theme.of(context).colorScheme.surface,
    borderRadius: BorderRadius.circular(feedLayout ? 0 : 12),
    clipBehavior: Clip.antiAlias,
    child: InkWell(
      onTap: () => context.push('/home-post/${item['id']}'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Stack(
            children: [
              AspectRatio(
                aspectRatio: 1.5,
                child: HomePicture(
                  url: item['coverUrl'] as String? ?? '',
                  label: item['title'] as String,
                ),
              ),
              Positioned(
                right: 16,
                bottom: 16,
                child: HomeSaveButton(
                  contentId: item['id'] as int,
                  mediaId: 'article',
                ),
              ),
            ],
          ),
          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  item['title'] as String,
                  style: Theme.of(context).textTheme.titleLarge?.copyWith(
                    fontWeight: FontWeight.w700,
                    fontSize: feedLayout ? 16 : null,
                  ),
                ),
                const SizedBox(height: 10),
                Text(item['caption'] as String? ?? ''),
                const SizedBox(height: 12),
                const Text('Read story →'),
              ],
            ),
          ),
        ],
      ),
    ),
  );
}

class ServiceSearchScreen extends ConsumerStatefulWidget {
  const ServiceSearchScreen({super.key});
  @override
  ConsumerState<ServiceSearchScreen> createState() =>
      _ServiceSearchScreenState();
}

class _ServiceSearchScreenState extends ConsumerState<ServiceSearchScreen> {
  String query = '';
  @override
  Widget build(BuildContext context) {
    final catalog = ref.watch(serviceDetailsProvider);
    final results = (catalog.value ?? [])
        .where(
          (row) => (row['title'] as String).toLowerCase().contains(
            query.trim().toLowerCase(),
          ),
        )
        .toList();
    return MarketPage(
      title: 'Get Expert Help',
      dark: true,
      children: [
        TextField(
          autofocus: true,
          onChanged: (value) => setState(() => query = value),
          decoration: const InputDecoration(
            hintText: 'What service do you need?',
            prefixIcon: Icon(Icons.search),
          ),
        ),
        if (catalog.isLoading)
          const Center(child: CircularProgressIndicator())
        else if (catalog.hasError)
          TextButton(
            onPressed: () => ref.invalidate(serviceDetailsProvider),
            child: const Text('Retry services'),
          )
        else if (results.isEmpty)
          const Text('No matching services. Try another service name.')
        else
          for (final row in results)
            Column(
              children: [
                Material(
                  color: Theme.of(context).colorScheme.surface,
                  child: ListTile(
                    contentPadding: EdgeInsets.zero,
                    title: Text(row['title'] as String),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () => context.push(
                      '/request-service/${row['id']}',
                      extra: Service.fromId(
                        row['id'] as String,
                        title: row['title'] as String,
                      ),
                    ),
                  ),
                ),
                const Divider(height: 1),
              ],
            ),
      ],
    );
  }
}

final homePostProvider = FutureProvider.autoDispose
    .family<Map<String, dynamic>, int>((ref, id) async {
      ref.watch(authProvider);
      final response = await ref
          .watch(apiClientProvider)
          .get('/home-content/$id');
      return Map<String, dynamic>.from(response.data as Map);
    });

class HomePostScreen extends ConsumerWidget {
  const HomePostScreen({super.key, required this.id});
  final int id;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final post = ref.watch(homePostProvider(id));
    return MarketPage(
      title: post.value?['kind'] == 'idea' ? 'Home ideas' : 'Stories',
      dark: true,
      children: [
        if (post.isLoading)
          const Center(child: CircularProgressIndicator())
        else if (post.hasError)
          Column(
            children: [
              const Text('This post could not load or is no longer available.'),
              TextButton(
                onPressed: () => ref.invalidate(homePostProvider(id)),
                child: const Text('Try again'),
              ),
            ],
          )
        else if (post.value case final item?) ...[
          if (item['kind'] == 'idea')
            HomePhotoCollection(key: ValueKey(item['id']), item: item)
          else ...[
            Text(
              item['title'] as String,
              style: Theme.of(context).textTheme.headlineMedium
                  ?.copyWith(fontWeight: FontWeight.w700),
            ),
            Row(
              children: [
                const Expanded(
                  child: Text('Quality Copilot · Home inspiration'),
                ),
                HomeSaveButton(contentId: id, mediaId: 'article'),
              ],
            ),
            AspectRatio(
              aspectRatio: 1.5,
              child: HomePicture(
                url: item['coverUrl'] as String? ?? '',
                label: item['title'] as String,
              ),
            ),
            Text(
              item['caption'] as String? ?? '',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            for (final block in (item['body'] as List).cast<Map>())
              if (block['type'] == 'paragraph')
                Text(
                  block['text'] as String,
                  style: Theme.of(context).textTheme.bodyLarge
                      ?.copyWith(height: 1.8),
                )
              else
                Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    AspectRatio(
                      aspectRatio: 1.35,
                      child: HomePicture(
                        url: block['url'] as String,
                        label:
                            block['caption'] as String? ?? 'Home inspiration',
                      ),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      block['caption'] as String? ?? '',
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                    Align(
                      alignment: Alignment.centerRight,
                      child: HomeSaveButton(contentId: id, mediaId: 'article'),
                    ),
                  ],
                ),
          ],
        ],
      ],
    );
  }
}

class SavedHomeScreen extends ConsumerWidget {
  const SavedHomeScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final saved = ref.watch(savedHomeProvider);
    return MarketPage(
      title: 'Saved ideas',
      dark: true,
      children: [
        if (saved.isLoading)
          const Center(child: CircularProgressIndicator())
        else if (saved.hasError)
          TextButton(
            onPressed: () => ref.invalidate(savedHomeProvider),
            child: const Text('Retry saved ideas'),
          )
        else if (saved.value?.isEmpty == true)
          Column(
            children: [
              const Icon(Icons.favorite_border, size: 48),
              const SizedBox(height: 16),
              const Text(
                'Save photos and stories you love using the heart button.',
              ),
              TextButton(
                onPressed: () => context.go('/customer-home'),
                child: const Text('Explore inspiration'),
              ),
            ],
          )
        else
          for (final item in saved.value ?? <Map<String, dynamic>>[])
            if (item['kind'] == 'blog')
              HomeBlogCard(item: item)
            else
              Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  InkWell(
                    onTap: () => context.push(
                      item['project'] is Map
                          ? '/feed-project/${item['id']}?photo=${Uri.encodeComponent(item['mediaId'].toString())}'
                          : '/home-post/${item['id']}',
                    ),
                    child: AspectRatio(
                      aspectRatio: 1.4,
                      child: HomePicture(
                        url:
                            ((item['media'] as List)
                                    .where(
                                      (photo) => photo['id'] == item['mediaId'],
                                    )
                                    .firstOrNull?['url']
                                as String?) ??
                            '',
                        label: item['title'] as String,
                      ),
                    ),
                  ),
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          item['title'] as String,
                          style: Theme.of(context).textTheme.titleMedium,
                        ),
                      ),
                      HomeSaveButton(
                        contentId: item['id'] as int,
                        mediaId: item['mediaId'] as String,
                      ),
                    ],
                  ),
                ],
              ),
      ],
    );
  }
}
