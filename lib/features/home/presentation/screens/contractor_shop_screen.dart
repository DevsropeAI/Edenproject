import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../../core/config/app_config.dart';
import '../../../../core/network/api_client.dart';

final contractorShopProvider = FutureProvider.autoDispose<List<ShopMaterial>>((
  ref,
) async {
  final response = await ref.watch(apiClientProvider).get('/materials');
  final data = response.data['materials'];
  if (data is! List) throw const FormatException('Invalid catalog');
  return data
      .whereType<Map>()
      .map((item) => ShopMaterial(Map<String, dynamic>.from(item)))
      .where((item) => item.id.isNotEmpty && item.brand.isNotEmpty)
      .toList();
});

class ShopMaterial {
  final Map<String, dynamic> data;
  const ShopMaterial(this.data);

  String text(String key) => data[key]?.toString().trim() ?? '';
  String get id => text('id');
  String get name => text('name');
  String get brand => text('brand');
  String get supplier => text('supplier');
  String get slug => text('slug');
  String get category => text('category');
  String get description => text('description');
  String get brandKey => brand.toLowerCase();

  String get image {
    final path = text('imageUrl');
    if (!RegExp(r'^/api/service-images/[a-f0-9]{64}\.(jpg|png|webp)$')
        .hasMatch(path))
      return '';
    return Uri.parse(AppConfig.apiBaseUrl).resolve(path).toString();
  }

  String get price {
    final cents = num.tryParse(text('priceCents'));
    if (cents == null || cents <= 0) return 'Contact for price';
    final unit = text('unit');
    return 'CA\$${(cents / 100).toStringAsFixed(2)}'
        '${unit.isEmpty ? '' : ' / $unit'}';
  }

  bool matches(String query) {
    return '$name $brand $category $supplier $description'
        .toLowerCase()
        .contains(query.toLowerCase().trim());
  }
}

class ContractorShopScreen extends ConsumerStatefulWidget {
  const ContractorShopScreen({super.key});

  @override
  ConsumerState<ContractorShopScreen> createState() =>
      _ContractorShopScreenState();
}

class _ContractorShopScreenState extends ConsumerState<ContractorShopScreen> {
  String _query = '';
  final int _seed = Random().nextInt(1 << 30);

  Future<void> _refresh() async {
    ref.invalidate(contractorShopProvider);
    await ref.read(contractorShopProvider.future);
  }

  void _openBrand(String brand, List<ShopMaterial> materials) {
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) =>
            _BrandMaterialsScreen(brand: brand, materials: materials),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final catalog = ref.watch(contractorShopProvider);
    return Scaffold(
      backgroundColor: Colors.white,
      appBar: AppBar(
        backgroundColor: Colors.white,
        title: const Text(
          'Shop',
          style: TextStyle(fontWeight: FontWeight.w800),
        ),
      ),
      body: catalog.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (_, _) => Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Text('Unable to load materials.'),
              TextButton(onPressed: _refresh, child: const Text('Retry')),
            ],
          ),
        ),
        data: (materials) {
          final groups = <String, List<ShopMaterial>>{};
          for (final material in materials) {
            groups.putIfAbsent(material.brandKey, () => []).add(material);
          }

          final brands =
              groups.values
                  .where((items) => items.any((item) => item.matches(_query)))
                  .toList()
                ..sort((a, b) => a.first.brandKey.compareTo(b.first.brandKey));

          final seenImages = <String>{};
          final featured =
              materials
                  .where(
                    (item) =>
                        item.image.isNotEmpty && seenImages.add(item.image),
                  )
                  .toList()
                ..shuffle(Random(_seed));
          final preview = featured.take(4).toList();

          return RefreshIndicator(
            onRefresh: _refresh,
            child: CustomScrollView(
              physics: const AlwaysScrollableScrollPhysics(),
              slivers: [
                SliverPadding(
                  padding: const EdgeInsets.fromLTRB(16, 8, 16, 20),
                  sliver: SliverToBoxAdapter(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        _ShopSearch(
                          hint: 'Search brands or materials',
                          onChanged: (value) => setState(() => _query = value),
                        ),
                        if (_query.trim().isEmpty && preview.isNotEmpty) ...[
                          const SizedBox(height: 22),
                          const Text(
                            'Ideas for you',
                            style: TextStyle(color: Colors.black54),
                          ),
                          const SizedBox(height: 5),
                          const Text(
                            'Discover materials',
                            style: TextStyle(
                              fontSize: 24,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                          const SizedBox(height: 14),
                          ClipRRect(
                            borderRadius: BorderRadius.circular(20),
                            child: SizedBox(
                              height: 190,
                              child: Row(
                                children: [
                                  for (var i = 0; i < preview.length; i++) ...[
                                    if (i > 0) const SizedBox(width: 2),
                                    Expanded(
                                      child: InkWell(
                                        onTap: () => _openBrand(
                                          preview[i].brand,
                                          groups[preview[i].brandKey]!,
                                        ),
                                        child: _ShopImage(material: preview[i]),
                                      ),
                                    ),
                                  ],
                                ],
                              ),
                            ),
                          ),
                        ],
                        const SizedBox(height: 24),
                        Text(
                          'Explore brands (${brands.length})',
                          style: const TextStyle(
                            fontSize: 21,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                if (brands.isEmpty)
                  const SliverToBoxAdapter(
                    child: Padding(
                      padding: EdgeInsets.all(24),
                      child: Center(child: Text('No matching brands found.')),
                    ),
                  ),
                SliverPadding(
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  sliver: SliverList.builder(
                    itemCount: brands.length,
                    itemBuilder: (context, index) {
                      final items = brands[index];
                      final images = items
                          .where((item) => item.image.isNotEmpty)
                          .take(4)
                          .toList();
                      return Padding(
                        padding: const EdgeInsets.only(bottom: 24),
                        child: InkWell(
                          onTap: () => _openBrand(items.first.brand, items),
                          borderRadius: BorderRadius.circular(16),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  Expanded(
                                    child: Text(
                                      items.first.brand,
                                      style: const TextStyle(
                                        fontSize: 19,
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                  ),
                                  const Icon(Icons.chevron_right),
                                ],
                              ),
                              Text(
                                '${items.length} materials',
                                style: const TextStyle(color: Colors.black54),
                              ),
                              const SizedBox(height: 10),
                              if (images.isNotEmpty)
                                ClipRRect(
                                  borderRadius: BorderRadius.circular(16),
                                  child: SizedBox(
                                    height: 125,
                                    child: Row(
                                      children: [
                                        for (
                                          var i = 0;
                                          i < images.length;
                                          i++
                                        ) ...[
                                          if (i > 0) const SizedBox(width: 2),
                                          Expanded(
                                            child: _ShopImage(
                                              material: images[i],
                                            ),
                                          ),
                                        ],
                                      ],
                                    ),
                                  ),
                                ),
                            ],
                          ),
                        ),
                      );
                    },
                  ),
                ),
                const SliverToBoxAdapter(child: SizedBox(height: 30)),
              ],
            ),
          );
        },
      ),
    );
  }
}

class _ShopSearch extends StatelessWidget {
  final String hint;
  final ValueChanged<String> onChanged;
  const _ShopSearch({required this.hint, required this.onChanged});

  @override
  Widget build(BuildContext context) {
    return TextField(
      onChanged: onChanged,
      decoration: InputDecoration(
        hintText: hint,
        prefixIcon: const Icon(Icons.search),
        contentPadding: const EdgeInsets.symmetric(vertical: 15),
        filled: true,
        fillColor: const Color(0xfff6f6f6),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(22),
          borderSide: BorderSide.none,
        ),
      ),
    );
  }
}

class _ShopImage extends StatelessWidget {
  final ShopMaterial material;
  const _ShopImage({required this.material});

  @override
  Widget build(BuildContext context) {
    const fallback = ColoredBox(
      color: Color(0xfff0f0f0),
      child: Center(child: Icon(Icons.image_outlined)),
    );
    if (material.image.isEmpty) return fallback;
    return CachedNetworkImage(
      imageUrl: material.image,
      width: double.infinity,
      height: double.infinity,
      fit: BoxFit.cover,
      placeholder: (_, _) => fallback,
      errorWidget: (_, _, _) => fallback,
    );
  }
}

class _BrandMaterialsScreen extends StatefulWidget {
  final String brand;
  final List<ShopMaterial> materials;
  const _BrandMaterialsScreen({required this.brand, required this.materials});

  @override
  State<_BrandMaterialsScreen> createState() => _BrandMaterialsScreenState();
}

class _BrandMaterialsScreenState extends State<_BrandMaterialsScreen> {
  String _query = '';
  int _limit = 30;

  @override
  Widget build(BuildContext context) {
    final filtered = widget.materials
        .where((item) => item.matches(_query))
        .toList();
    final visible = filtered.take(_limit).toList();

    return Scaffold(
      backgroundColor: Colors.white,
      appBar: AppBar(
        backgroundColor: Colors.white,
        title: Text(
          widget.brand,
          style: const TextStyle(fontWeight: FontWeight.w800),
        ),
      ),
      body: NotificationListener<ScrollNotification>(
        onNotification: (notification) {
          if (notification.metrics.extentAfter < 500 &&
              _limit < filtered.length) {
            setState(() => _limit += 30);
          }
          return false;
        },
        child: ListView(
          padding: const EdgeInsets.fromLTRB(10, 8, 10, 30),
          children: [
            _ShopSearch(
              hint: 'Search ${widget.brand} materials',
              onChanged: (value) => setState(() {
                _query = value;
                _limit = 30;
              }),
            ),
            const SizedBox(height: 14),
            Text(
              '${filtered.length} materials',
              style: const TextStyle(color: Colors.black54),
            ),
            const SizedBox(height: 12),
            if (filtered.isEmpty)
              const Center(child: Text('No matching materials.')),
            LayoutBuilder(
              builder: (context, constraints) {
                final count = constraints.maxWidth >= 1000
                    ? 4
                    : constraints.maxWidth >= 650
                    ? 3
                    : 2;
                final columns = List.generate(count, (_) => <Widget>[]);
                final heights = List<double>.filled(count, 0);
                for (final item in visible) {
                  var column = 0;
                  for (var j = 1; j < count; j++) {
                    if (heights[j] < heights[column]) column = j;
                  }
                  final ratio = [
                    0.72,
                    1.05,
                    0.86,
                    1.25,
                  ][item.id.codeUnits.fold<int>(0, (a, b) => a + b) % 4];
                  columns[column].add(
                    _MaterialTile(material: item, ratio: ratio),
                  );
                  heights[column] += 1 / ratio + 0.65;
                }
                return Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    for (var i = 0; i < count; i++) ...[
                      if (i > 0) const SizedBox(width: 8),
                      Expanded(child: Column(children: columns[i])),
                    ],
                  ],
                );
              },
            ),
            if (_limit < filtered.length)
              TextButton(
                onPressed: () => setState(() => _limit += 30),
                child: const Text('Load more materials'),
              ),
          ],
        ),
      ),
    );
  }
}

class _MaterialTile extends StatelessWidget {
  final ShopMaterial material;
  final double ratio;
  const _MaterialTile({required this.material, required this.ratio});

  Future<void> _visitSupplier(BuildContext context) async {
    if (!RegExp(r'^[a-z0-9]+(?:-[a-z0-9]+)*$').hasMatch(material.slug)) return;
    const site = String.fromEnvironment(
      'EDEN_WEBSITE_URL',
      defaultValue: 'https://qualitycopilot.ca',
    );
    final url = Uri.parse(
      '${site.replaceAll(RegExp(r'/+$'), '')}/${material.slug}',
    );
    var opened = false;
    try {
      opened = await launchUrl(url, mode: LaunchMode.externalApplication);
    } catch (_) {}
    if (!opened && context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Unable to open supplier profile.')),
      );
    }
  }

  void _details(BuildContext context) {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (sheetContext) => SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(18),
                child: AspectRatio(
                  aspectRatio: 1,
                  child: _ShopImage(material: material),
                ),
              ),
              const SizedBox(height: 16),
              Text(
                material.name,
                style: const TextStyle(
                  fontSize: 24,
                  fontWeight: FontWeight.w800,
                ),
              ),
              Text(material.brand),
              Text(material.supplier),
              const SizedBox(height: 10),
              Text(
                material.price,
                style: const TextStyle(
                  fontSize: 20,
                  fontWeight: FontWeight.w700,
                ),
              ),
              const SizedBox(height: 12),
              Text(material.description),
              const SizedBox(height: 20),
              if (material.slug.isNotEmpty)
                FilledButton(
                  onPressed: () => _visitSupplier(sheetContext),
                  child: const Text('Visit site'),
                ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 22),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          InkWell(
            onTap: () => _details(context),
            child: ClipRRect(
              borderRadius: BorderRadius.circular(18),
              child: AspectRatio(
                aspectRatio: ratio,
                child: _ShopImage(material: material),
              ),
            ),
          ),
          if (material.slug.isNotEmpty)
            InkWell(
              onTap: () => _visitSupplier(context),
              child: const Padding(
                padding: EdgeInsets.symmetric(horizontal: 5, vertical: 11),
                child: Row(
                  children: [
                    Expanded(
                      child: Text(
                        'Visit site',
                        style: TextStyle(fontWeight: FontWeight.w600),
                      ),
                    ),
                    Icon(Icons.north_east, size: 18),
                  ],
                ),
              ),
            ),
          const SizedBox(height: 5),
          Text(
            material.brand,
            style: const TextStyle(fontWeight: FontWeight.w600),
          ),
          Text(material.name, maxLines: 2, overflow: TextOverflow.ellipsis),
          const SizedBox(height: 4),
          Text(
            material.price,
            style: const TextStyle(fontWeight: FontWeight.w700),
          ),
          if (material.supplier.isNotEmpty)
            Text(
              material.supplier,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(fontSize: 12, color: Colors.black54),
            ),
        ],
      ),
    );
  }
}
