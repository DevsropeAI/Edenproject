import '../../../../core/widgets/desktop_workspace.dart';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/glass_controls.dart';
import '../../marketplace.dart';
import 'marketplace_screens.dart';

IconData _mobileServiceIcon(Service service) {
  final label = service.label.toLowerCase();
  if (service.isSnow) return Icons.ac_unit;
  if (label.contains('tree')) return Icons.park_outlined;
  if (label.contains('hardscap')) return Icons.grid_on_outlined;
  if (label.contains('leaf') || label.contains('leaves')) {
    return Icons.eco_outlined;
  }
  if (label.contains('lawn') || label.contains('grass')) {
    return Icons.grass;
  }
  if (label.contains('landscap') || label.contains('garden')) {
    return Icons.yard_outlined;
  }
  if (label.contains('clean') || label.contains('wash')) {
    return Icons.cleaning_services_outlined;
  }
  if (label.contains('paint')) return Icons.format_paint_outlined;
  if (label.contains('plumb')) return Icons.plumbing_outlined;
  if (label.contains('electric')) return Icons.electrical_services_outlined;
  if (label.contains('gutter')) return Icons.water_drop_outlined;
  return Icons.home_repair_service_outlined;
}

class ExploreServicesScreen extends ConsumerWidget {
  const ExploreServicesScreen({super.key, this.isHome = false});
  final bool isHome;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final catalog = ref.watch(serviceCatalogProvider);
    final details =
        ref.watch(serviceDetailsProvider).value ??
        const <Map<String, dynamic>>[];
    final services = [
      for (final service in catalog.value?.keys ?? <Service>[])
        (
          service,
          EdenDesktopLayout.enabled(context)
              ? (service.isSnow
                    ? Icons.ac_unit
                    : Icons.home_repair_service_outlined)
              : _mobileServiceIcon(service),
          details
                      .where((row) => row['id'] == service.name)
                      .firstOrNull?['description']
                  as String? ??
              'Home services',
        ),
    ];
    String categoryFor(Service service) {
      return details.where((row) => row['id'] == service.name)
          .firstOrNull?['categoryName'] as String? ?? 'Other services';
    }
    final categories = services.map((entry) => categoryFor(entry.$1)).toSet().toList()
      ..sort((a, b) => a == 'Other services' ? 1 : b == 'Other services' ? -1 : a.compareTo(b));
    return MarketPage(
      title: 'Explore services',
      dark: true,
      darkNavigation: isHome ? const CustomerNavigation(index: 0) : null,
      children: [
        const MarketBanner(
          'What do you need done today?',
          'Book and manage services for your home.',
          Icons.home_work_outlined,
        ),
        Builder(
          builder: (context) => Text(
            'Explore services',
            style: Theme.of(context).textTheme.titleLarge,
          ),
        ),
        if (catalog.isLoading)
          const ShimmerBox(height: EdenSpacing.control * 2),
        if (catalog.hasError)
          TextButton(
            onPressed: () => ref.invalidate(serviceCatalogProvider),
            child: const Text('Retry loading services'),
          ),
        if (catalog.value?.isEmpty == true)
          EmptyState(
            icon: Icons.home_repair_service_outlined,
            message: 'No services are available right now.',
            action: TextButton(
              onPressed: () => ref.invalidate(serviceCatalogProvider),
              child: const Text('Refresh services'),
            ),
          ),
        for (final category in categories) ...[
          Text(category, style: Theme.of(context).textTheme.titleLarge),
          LayoutBuilder(
            builder: (context, constraints) {
              final columns = EdenDesktopLayout.enabled(context)
                  ? (constraints.maxWidth / 280).floor().clamp(2, 4)
                  : constraints.maxWidth < 300
                  ? 1
                  : 2;
              final width =
                  (constraints.maxWidth - EdenSpacing.screen * (columns - 1)) /
                  columns;
              return Wrap(
                spacing: EdenDesktopLayout.enabled(context)
                    ? EdenSpacing.screen
                    : 12.0,
                runSpacing: EdenDesktopLayout.enabled(context)
                    ? EdenSpacing.screen
                    : 12.0,
                children: [
                  for (final (service, icon, description) in services)
                    if (categoryFor(service) == category)
                    SizedBox(
                      width: width,
                      child: GlassCard(
                        raised: true,
                        child: InkWell(
                          onTap: () =>
                              context.push('/properties', extra: service),
                          child: ConstrainedBox(
                            constraints: const BoxConstraints(
                              minHeight: EdenSpacing.control,
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Container(
                                  padding: const EdgeInsets.all(10),
                                  decoration: BoxDecoration(
                                    color: EdenDarkColors.accent.withValues(
                                      alpha: .12,
                                    ),
                                    borderRadius: BorderRadius.circular(12),
                                  ),
                                  child: Icon(
                                    icon,
                                    color: EdenDarkColors.accentInk,
                                  ),
                                ),
                                const SizedBox(height: EdenSpacing.gap),
                                Text(
                                  service.label,
                                  style: Theme.of(context).textTheme.labelLarge,
                                ),
                                const SizedBox(height: EdenSpacing.xs),
                                Text(
                                  description,
                                  style: Theme.of(context).textTheme.bodySmall,
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                    ),
                ],
              );
            },
          ),
        ],
        SecondaryButton(
          onPressed: () => context.push('/customer-overview'),
          icon: Icons.space_dashboard_outlined,
          label: 'My dashboard',
        ),
        SecondaryButton(
          highlight: true,
          onPressed: () => context.push('/properties'),
          icon: Icons.home_work_outlined,
          label: 'Manage properties',
        ),
      ],
    );
  }
}
