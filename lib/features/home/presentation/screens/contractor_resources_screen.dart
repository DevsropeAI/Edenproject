import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../../core/config/app_config.dart';
import '../../../../core/network/api_client.dart';

final contractorResourcesProvider =
    FutureProvider.autoDispose<List<ContractorResource>>((ref) async {
      final response = await ref
          .watch(apiClientProvider)
          .get('/contractor-resources');
      final items = response.data['items'];
      if (items is! List) throw const FormatException('Invalid resources');
      return items
          .whereType<Map>()
          .map((item) => ContractorResource(Map<String, dynamic>.from(item)))
          .toList();
    });

class ContractorResource {
  final Map<String, dynamic> data;
  const ContractorResource(this.data);

  String text(String key) => data[key]?.toString().trim() ?? '';
  String get id => text('id');
  String get kind => text('kind');
  String get title => text('title');
  String get category => text('category');
  String get description => text('description');
  String get link => text('linkUrl');

  String get image {
    final path = text('imageUrl');
    if (!RegExp(r'^/api/service-images/[a-f0-9]{64}\.(jpg|png|webp)$')
        .hasMatch(path)) {
      return '';
    }
    return Uri.parse(AppConfig.apiBaseUrl).resolve(path).toString();
  }

  bool matches(String query) => '$title $category $description'
      .toLowerCase()
      .contains(query.toLowerCase());
}

class ContractorResourcesScreen extends ConsumerStatefulWidget {
  final bool training;
  const ContractorResourcesScreen({super.key, this.training = false});

  @override
  ConsumerState<ContractorResourcesScreen> createState() =>
      _ContractorResourcesScreenState();
}

class _ContractorResourcesScreenState
    extends ConsumerState<ContractorResourcesScreen> {
  String query = '';
  String category = '';
  String get title => widget.training ? 'Training' : 'Library';

  Future<void> refresh() async {
    ref.invalidate(contractorResourcesProvider);
    try {
      await ref.read(contractorResourcesProvider.future);
    } catch (_) {}
  }

  void open(ContractorResource item) {
    Navigator.of(context)
        .push(MaterialPageRoute(builder: (_) => _ResourceDetail(item: item)));
  }

  @override
  Widget build(BuildContext context) {
    final resources = ref.watch(contractorResourcesProvider);
    return Scaffold(
      backgroundColor: Colors.white,
      appBar: AppBar(
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
        title: Text(
          title,
          style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700),
        ),
      ),
      body: resources.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (_, _) => Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Text('Could not load resources.'),
              TextButton(onPressed: refresh, child: const Text('Retry')),
            ],
          ),
        ),
        data: (all) {
          final items = all
              .where(
                (item) =>
                    item.kind == (widget.training ? 'training' : 'library'),
              )
              .toList();

          final categories =
              items
                  .map((item) => item.category)
                  .where((value) => value.isNotEmpty)
                  .toSet()
                  .toList()
                ..sort();

          final filtered = items
              .where(
                (item) =>
                    item.matches(query) &&
                    (category.isEmpty || item.category == category),
              )
              .toList();

          return RefreshIndicator(
            onRefresh: refresh,
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(12, 8, 12, 24),
              children: [
                if (!widget.training) ...[
                  TextField(
                    onChanged: (value) => setState(() => query = value.trim()),
                    decoration: InputDecoration(
                      hintText: 'Search library',
                      prefixIcon: const Icon(Icons.search, size: 20),
                      filled: true,
                      fillColor: const Color(0xFFF4F4F2),
                      isDense: true,
                      border: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(24),
                        borderSide: BorderSide.none,
                      ),
                    ),
                  ),
                  if (categories.isNotEmpty)
                    SizedBox(
                      height: 52,
                      child: ListView(
                        scrollDirection: Axis.horizontal,
                        children: [
                          for (final value in ['', ...categories])
                            Padding(
                              padding: const EdgeInsets.only(right: 7),
                              child: ChoiceChip(
                                label: Text(value.isEmpty ? 'All' : value),
                                selected: category == value,
                                onSelected: (_) =>
                                    setState(() => category = value),
                              ),
                            ),
                        ],
                      ),
                    ),
                  const SizedBox(height: 10),
                ],
                if (filtered.isEmpty)
                  Padding(
                    padding: const EdgeInsets.all(40),
                    child: Text(
                      items.isEmpty
                          ? 'No $title content has been published yet.'
                          : 'No matching resources.',
                      textAlign: TextAlign.center,
                      style: const TextStyle(color: Colors.black54),
                    ),
                  )
                else if (widget.training)
                  for (final item in filtered)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 18),
                      child: _TrainingPoster(
                        item: item,
                        onTap: () => open(item),
                      ),
                    )
                else
                  LayoutBuilder(
                    builder: (context, constraints) {
                      final count = constraints.maxWidth >= 900
                          ? 4
                          : constraints.maxWidth >= 600
                          ? 3
                          : 2;
                      final columns = List.generate(count, (_) => <Widget>[]);
                      final heights = List<double>.filled(count, 0);

                      for (final item in filtered) {
                        final seed = item.id.codeUnits.fold<int>(
                          0,
                          (sum, value) => sum + value,
                        );
                        final ratio = [0.72, 0.9, 1.15, 0.82][seed % 4];
                        var column = 0;
                        for (var i = 1; i < count; i++) {
                          if (heights[i] < heights[column]) column = i;
                        }
                        columns[column].add(
                          Padding(
                            padding: const EdgeInsets.only(bottom: 12),
                            child: _LibraryCard(
                              item: item,
                              ratio: ratio,
                              onTap: () => open(item),
                            ),
                          ),
                        );
                        heights[column] +=
                            (constraints.maxWidth / count) / ratio + 70;
                      }

                      return Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          for (var i = 0; i < count; i++) ...[
                            if (i > 0) const SizedBox(width: 10),
                            Expanded(child: Column(children: columns[i])),
                          ],
                        ],
                      );
                    },
                  ),
              ],
            ),
          );
        },
      ),
    );
  }
}

class _ResourceImage extends StatelessWidget {
  final ContractorResource item;
  final BoxFit fit;
  const _ResourceImage({required this.item, this.fit = BoxFit.cover});

  @override
  Widget build(BuildContext context) {
    const fallback = ColoredBox(
      color: Color(0xFFF0F0ED),
      child: Center(child: Icon(Icons.image_outlined, color: Colors.black38)),
    );
    if (item.image.isEmpty) return fallback;
    return CachedNetworkImage(
      imageUrl: item.image,
      width: double.infinity,
      fit: fit,
      placeholder: (_, _) => const SizedBox(
        height: 150,
        child: Center(child: CircularProgressIndicator(strokeWidth: 2)),
      ),
      errorWidget: (_, _, _) => fallback,
    );
  }
}

class _LibraryCard extends StatelessWidget {
  final ContractorResource item;
  final double ratio;
  final VoidCallback onTap;
  const _LibraryCard({
    required this.item,
    required this.ratio,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      borderRadius: BorderRadius.circular(12),
      onTap: onTap,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(12),
            child: AspectRatio(
              aspectRatio: ratio,
              child: _ResourceImage(item: item),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(3, 8, 3, 2),
            child: Text(
              item.title,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
            ),
          ),
          if (item.category.isNotEmpty)
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 3),
              child: Text(
                item.category,
                style: const TextStyle(fontSize: 12, color: Colors.black54),
              ),
            ),
        ],
      ),
    );
  }
}

class _TrainingPoster extends StatelessWidget {
  final ContractorResource item;
  final VoidCallback onTap;
  const _TrainingPoster({required this.item, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            item.title,
            style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: 10),
          _ResourceImage(item: item, fit: BoxFit.contain),
          if (item.description.isNotEmpty) ...[
            const SizedBox(height: 8),
            Text(
              item.description,
              maxLines: 3,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(fontSize: 14),
            ),
          ],
        ],
      ),
    );
  }
}

class _ResourceDetail extends StatelessWidget {
  final ContractorResource item;
  const _ResourceDetail({required this.item});

  Future<void> openLink(BuildContext context) async {
    final uri = Uri.tryParse(item.link);
    if (uri == null || uri.scheme != 'https' || uri.host.isEmpty) return;
    try {
      if (await launchUrl(uri, mode: LaunchMode.externalApplication)) return;
    } catch (_) {}
    if (context.mounted) {
      ScaffoldMessenger.of(context)
          .showSnackBar(const SnackBar(content: Text('Could not open link.')));
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.white,
      appBar: AppBar(
        backgroundColor: Colors.white,
        title: Text(item.kind == 'training' ? 'Training' : 'Library'),
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          GestureDetector(
            onTap: () => Navigator.of(context).push(
              MaterialPageRoute(
                builder: (_) => Scaffold(
                  backgroundColor: Colors.black,
                  appBar: AppBar(
                    backgroundColor: Colors.black,
                    foregroundColor: Colors.white,
                  ),
                  body: Center(
                    child: InteractiveViewer(
                      minScale: 1,
                      maxScale: 6,
                      child: _ResourceImage(item: item, fit: BoxFit.contain),
                    ),
                  ),
                ),
              ),
            ),
            child: _ResourceImage(item: item, fit: BoxFit.contain),
          ),
          const SizedBox(height: 16),
          Text(
            item.title,
            style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w700),
          ),
          if (item.category.isNotEmpty)
            Text(item.category, style: const TextStyle(color: Colors.black54)),
          const SizedBox(height: 12),
          if (item.description.isNotEmpty)
            SelectableText(
              item.description,
              style: const TextStyle(fontSize: 15, height: 1.5),
            ),
          if (item.link.isNotEmpty) ...[
            const SizedBox(height: 16),
            FilledButton(
              onPressed: () => openLink(context),
              child: const Text('Open resource'),
            ),
          ],
        ],
      ),
    );
  }
}
