import '../../../../core/config/app_config.dart';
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

class ExploreServicesScreen extends ConsumerStatefulWidget {
  const ExploreServicesScreen({super.key, this.isHome = false});
  final bool isHome;

  @override
  ConsumerState<ExploreServicesScreen> createState() =>
      _ExploreServicesScreenState();
}

class _ExploreServicesScreenState extends ConsumerState<ExploreServicesScreen> {
  String query = '';
  @override
  Widget build(BuildContext context) {
    final catalog = ref.watch(serviceCatalogProvider);
    final details =
        ref.watch(serviceDetailsProvider).value ??
        const <Map<String, dynamic>>[];
    final services = [
      for (final service in catalog.value?.keys ?? <Service>[])
        if (service.label.toLowerCase().contains(query.toLowerCase()))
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
    return MarketPage(
      title: 'Explore services',
      dark: true,
      darkNavigation: widget.isHome ? const CustomerNavigation(index: 0) : null,
      children: [
        TextField(
          decoration: const InputDecoration(
            hintText: 'Search services',
            prefixIcon: Icon(Icons.search),
          ),
          onChanged: (value) => setState(() => query = value.trim()),
        ),
        if (!catalog.isLoading &&
            !catalog.hasError &&
            services.isEmpty &&
            query.isNotEmpty)
          const EmptyState(
            icon: Icons.search_off,
            action: SizedBox.shrink(),
            message: 'No matching services. Try another service name.',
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
                for (final (service, icon, _) in services)
                  SizedBox(
                    width: width,
                    child: Material(
                      color: Theme.of(context).colorScheme.surface,
                      borderRadius: BorderRadius.circular(12),
                      clipBehavior: Clip.antiAlias,
                      child: InkWell(
                        onTap: () =>
                            context.push('/request-service/${service.name}', extra: service),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            AspectRatio(
                              aspectRatio: 1.25,
                              child: _ServicePhoto(
                                url:
                                    details
                                            .where(
                                              (row) =>
                                                  row['id'] == service.name,
                                            )
                                            .firstOrNull?['imageUrl']
                                        as String? ??
                                    '',
                                icon: icon,
                              ),
                            ),
                            Padding(
                              padding: const EdgeInsets.all(12),
                              child: SizedBox(
                                height: 52,
                                child: Text(
                                  service.label,
                                  maxLines: 2,
                                  overflow: TextOverflow.ellipsis,
                                  style: Theme.of(context).textTheme.titleSmall
                                      ?.copyWith(fontWeight: FontWeight.w600),
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
              ],
            );
          },
        ),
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

class _ServicePhoto extends StatelessWidget {
  const _ServicePhoto({required this.url, required this.icon});
  final String url;
  final IconData icon;
  @override
  Widget build(BuildContext context) {
    Widget fallback() => ColoredBox(
      color: EdenDarkColors.accent.withValues(alpha: .10),
      child: Center(
        child: Icon(icon, size: 44, color: EdenDarkColors.accentInk),
      ),
    );
    if (url.isEmpty) return fallback();
    final resolved = Uri.parse(AppConfig.apiBaseUrl).resolve(url).toString();
    return Image.network(
      resolved,
      fit: BoxFit.cover,
      errorBuilder: (_, error, stack) => fallback(),
      loadingBuilder: (_, child, progress) => progress == null
          ? child
          : const Center(child: CircularProgressIndicator()),
    );
  }
}
