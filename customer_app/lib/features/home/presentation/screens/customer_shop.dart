import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../../core/network/api_client.dart';
import 'customer_feed.dart' show customerFeedTheme;
import 'customer_inspiration_home.dart' show HomePicture;

final customerMaterialsProvider = FutureProvider<List<Map<String, dynamic>>>((
  ref,
) async {
  final result = await ref.watch(apiClientProvider).get('/materials');
  final data = result.data;
  return (data is Map ? data['materials'] as List? ?? [] : const [])
      .whereType<Map>()
      .map((item) => Map<String, dynamic>.from(item))
      .toList();
});

String _price(Map item) => (item['priceCents'] as num? ?? 0) > 0
    ? 'CA\$${((item['priceCents'] as num) / 100).toStringAsFixed(2)} / ${item['unit']}'
    : 'Price pending';

class CustomerShop extends ConsumerStatefulWidget {
  const CustomerShop({super.key});
  @override
  ConsumerState<CustomerShop> createState() => _CustomerShopState();
}

class _CustomerShopState extends ConsumerState<CustomerShop> {
  String query = '', category = '', brand = '';
  @override
  Widget build(BuildContext context) {
    final catalogue = ref.watch(customerMaterialsProvider);
    final all = catalogue.value ?? [];
    final categories =
        all.map((item) => item['category'].toString()).toSet().toList()..sort();
    final brands = all.map((item) => item['brand'].toString()).toSet().toList()
      ..sort();
    final results = all
        .where(
          (item) =>
              (category.isEmpty || category == item['category']) &&
              (brand.isEmpty || brand == item['brand']) &&
              [
                item['name'],
                item['brand'],
                item['category'],
                item['supplier'],
              ].join(' ').toLowerCase().contains(query.toLowerCase().trim()),
        )
        .toList();
    return Theme(
      data: customerFeedTheme(),
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Shop', style: TextStyle(fontSize: 19)),
        ),
        body: RefreshIndicator(
          onRefresh: () async {
            ref.invalidate(customerMaterialsProvider);
            await ref.read(customerMaterialsProvider.future);
          },
          child: ListView(
            padding: const EdgeInsets.all(12),
            physics: const AlwaysScrollableScrollPhysics(),
            children: [
              TextField(
                onChanged: (text) => setState(() => query = text),
                decoration: InputDecoration(
                  hintText: 'Search materials and brands',
                  prefixIcon: const Icon(Icons.search),
                  filled: true,
                  fillColor: const Color(0xFFF2F3F0),
                  border: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(8),
                    borderSide: BorderSide.none,
                  ),
                ),
              ),
              const SizedBox(height: 8),
              Row(
                children: [
                  Expanded(
                    child: DropdownButtonFormField<String>(
                      initialValue: '',
                      isExpanded: true,
                      decoration: const InputDecoration(labelText: 'Category'),
                      items: [
                        const DropdownMenuItem(
                          value: '',
                          child: Text('All categories'),
                        ),
                        ...categories.map(
                          (value) => DropdownMenuItem(
                            value: value,
                            child: Text(value, overflow: TextOverflow.ellipsis),
                          ),
                        ),
                      ],
                      onChanged: (value) =>
                          setState(() => category = value ?? ''),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: DropdownButtonFormField<String>(
                      initialValue: '',
                      isExpanded: true,
                      decoration: const InputDecoration(labelText: 'Brand'),
                      items: [
                        const DropdownMenuItem(
                          value: '',
                          child: Text('All brands'),
                        ),
                        ...brands.map(
                          (value) => DropdownMenuItem(
                            value: value,
                            child: Text(value, overflow: TextOverflow.ellipsis),
                          ),
                        ),
                      ],
                      onChanged: (value) => setState(() => brand = value ?? ''),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 16),
              if (catalogue.isLoading)
                const Center(child: CircularProgressIndicator())
              else if (catalogue.hasError)
                TextButton(
                  onPressed: () => ref.invalidate(customerMaterialsProvider),
                  child: const Text('Retry materials'),
                )
              else if (results.isEmpty)
                const Padding(
                  padding: EdgeInsets.all(24),
                  child: Text('No matching materials.'),
                )
              else
                LayoutBuilder(
                  builder: (context, constraints) {
                    final count = constraints.maxWidth >= 900 ? 4 : 2;
                    return Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        for (var column = 0; column < count; column++) ...[
                          if (column > 0) const SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              children: [
                                for (
                                  var index = column;
                                  index < results.length;
                                  index += count
                                )
                                  _MaterialTile(
                                    item: results[index],
                                    index: index,
                                  ),
                              ],
                            ),
                          ),
                        ],
                      ],
                    );
                  },
                ),
            ],
          ),
        ),
      ),
    );
  }
}

class _MaterialTile extends StatelessWidget {
  const _MaterialTile({required this.item, required this.index});
  final Map<String, dynamic> item;
  final int index;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 18),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        InkWell(
          onTap: () => context.push('/shop/${item['id']}'),
          borderRadius: BorderRadius.circular(15),
          child: ClipRRect(
            borderRadius: BorderRadius.circular(15),
            child: AspectRatio(
              aspectRatio: [0.8, 1.3, 1.0][index % 3],
              child: HomePicture(
                url: item['imageUrl']?.toString() ?? '',
                label: item['name'].toString(),
              ),
            ),
          ),
        ),
        const SizedBox(height: 5),
        InkWell(
          onTap: () => context.push(
            '/pros/profile/${Uri.encodeComponent(item['slug'].toString())}',
          ),
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 5),
            child: Text(
              item['brand'].toString(),
              style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700),
            ),
          ),
        ),
        InkWell(
          onTap: () => context.push('/shop/${item['id']}'),
          child: Text(
            item['name'].toString(),
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(fontSize: 14),
          ),
        ),
        Text(
          _price(item),
          style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
        ),
      ],
    ),
  );
}

class CustomerMaterialDetails extends ConsumerWidget {
  const CustomerMaterialDetails({super.key, required this.id});
  final String id;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final catalogue = ref.watch(customerMaterialsProvider);
    final item = (catalogue.value ?? [])
        .where((item) => item['id'] == id)
        .firstOrNull;
    return Theme(
      data: customerFeedTheme(),
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Material', style: TextStyle(fontSize: 19)),
        ),
        body: catalogue.isLoading
            ? const Center(child: CircularProgressIndicator())
            : item == null
            ? Center(
                child: TextButton(
                  onPressed: () => ref.invalidate(customerMaterialsProvider),
                  child: const Text('Material unavailable. Retry'),
                ),
              )
            : ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  ClipRRect(
                    borderRadius: BorderRadius.circular(16),
                    child: AspectRatio(
                      aspectRatio: 1,
                      child: HomePicture(
                        url: item['imageUrl']?.toString() ?? '',
                        label: item['name'].toString(),
                      ),
                    ),
                  ),
                  const SizedBox(height: 16),
                  Text(
                    item['name'].toString(),
                    style: const TextStyle(
                      fontSize: 22,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  Text(_price(item)),
                  TextButton(
                    onPressed: () => context.push(
                      '/pros/profile/${Uri.encodeComponent(item['slug'].toString())}',
                    ),
                    child: Text('Visit profile · ${item['supplier']}'),
                  ),
                  Text(item['description']?.toString() ?? ''),
                  if ((item['priceCents'] as num? ?? 0) > 0)
                    Padding(
                      padding: const EdgeInsets.only(top: 16),
                      child: FilledButton(
                        onPressed: () async {
                          const website = String.fromEnvironment(
                            'QC_PUBLIC_WEBSITE_URL',
                            defaultValue: 'https://qualitycopilot.ca',
                          );
                          try {
                            if (!await launchUrl(
                              Uri.parse(website)
                                  .resolve('/shop/${Uri.encodeComponent(id)}'),
                            )) {
                              throw StateError('Unavailable');
                            }
                          } catch (_) {
                            if (context.mounted) {
                              ScaffoldMessenger.of(context).showSnackBar(
                                const SnackBar(
                                  content: Text(
                                    'Could not open ordering. Please try again.',
                                  ),
                                ),
                              );
                            }
                          }
                        },
                        child: const Text('Order on QualityCopilot'),
                      ),
                    ),
                ],
              ),
      ),
    );
  }
}

class CustomerTraining extends StatelessWidget {
  const CustomerTraining({super.key});
  @override
  Widget build(BuildContext context) => Theme(
    data: customerFeedTheme(),
    child: Scaffold(
      appBar: AppBar(
        title: const Text('Training', style: TextStyle(fontSize: 19)),
      ),
      body: const Center(
        child: Padding(
          padding: EdgeInsets.all(24),
          child: Text('Training courses will appear here when available.'),
        ),
      ),
    ),
  );
}
