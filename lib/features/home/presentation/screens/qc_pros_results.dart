import 'qc_directory_card.dart';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'contractor_public_profile.dart';

import 'qc_find_pros.dart';

class QcProsResults extends ConsumerWidget {
  const QcProsResults({super.key, required this.area, required this.service});

  final String area;
  final String service;

  bool matches(Map pro) {
    final areas = pro['areas'];
    final services = pro['serviceIds'];
    final words = area.toLowerCase().trim().split(RegExp(r'\s+'));
    final areaMatch =
        area.isEmpty ||
        (areas is List &&
            areas.any(
              (item) => words.every(
                (word) => item.toString().toLowerCase().contains(word),
              ),
            ));
    final serviceMatch =
        service.isEmpty ||
        (services is List &&
            services.any((item) => item.toString() == service));
    return areaMatch && serviceMatch;
  }

  void openProfile(BuildContext context, Map pro) {
    final slug = pro['slug']?.toString() ?? '';
    if (slug.isEmpty) return;

    Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => QcPublishedProfileScreen(slug: slug)),
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final data = ref.watch(qcDiscoveryProvider);
    return Scaffold(
      backgroundColor: const Color(0xFFF1F1F1),
      appBar: AppBar(
        backgroundColor: Colors.white,
        foregroundColor: Colors.black,
        title: const Text('Find Quality Pros', style: TextStyle(fontSize: 18)),
      ),
      body: data.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (_, _) => Center(
          child: TextButton(
            onPressed: () => ref.invalidate(qcDiscoveryProvider),
            child: const Text('Retry loading professionals'),
          ),
        ),
        data: (value) {
          final pros = qcRecords(value['professionals'])
              .where(matches)
              .toList();
          final services = qcRecords(value['services']);
          final category =
              services
                  .where((s) => s['id'].toString() == service)
                  .map((s) => s['title'].toString())
                  .firstOrNull ??
              'All Professionals';

          return ListView(
            children: [
              Container(
                color: Colors.white,
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'All Professionals${service.isEmpty ? "" : "  ›  $category"}${area.isEmpty ? "" : "  ›  $area"}',
                      style: const TextStyle(
                        fontSize: 12,
                        color: Colors.black54,
                      ),
                    ),
                    const SizedBox(height: 14),
                    Row(
                      children: [
                        const Icon(Icons.location_on_outlined, size: 20),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(area.isEmpty ? 'All locations' : area),
                        ),
                        TextButton(
                          onPressed: () => Navigator.of(context).pop(),
                          child: const Text('Change'),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Text(
                      '${pros.length} Professionals',
                      style: const TextStyle(
                        fontSize: 20,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
                ),
              ),
              if (pros.isEmpty)
                const Padding(
                  padding: EdgeInsets.all(30),
                  child: Text(
                    'No matching professionals. Try another location or category.',
                    textAlign: TextAlign.center,
                  ),
                ),
              for (final pro in pros)
                QcDirectoryCard(
                  key: ValueKey(pro['slug']),
                  pro: pro,
                  projects: qcRecords(value['projects'])
                      .where((project) => project['slug'] == pro['slug'])
                      .toList(),
                  onOpen: () => openProfile(context, pro),
                ),
            ],
          );
        },
      ),
    );
  }
}
