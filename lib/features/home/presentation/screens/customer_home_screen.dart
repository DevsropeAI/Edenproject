import '../../../../core/widgets/desktop_workspace.dart';
import 'customer_desktop_overview.dart';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/widgets/glass_controls.dart';

import '../../../auth/providers/auth_provider.dart';
import '../../../auth/domain/auth_state.dart';
import '../../marketplace.dart';
import 'marketplace_screens.dart';
import 'customer_booking_tabs.dart';

class CustomerHomeScreen extends ConsumerWidget {
  const CustomerHomeScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => MarketPage(
    title: EdenDesktopLayout.enabled(context) ? 'Overview' : 'Quality Copilot',
    dark: true,
    darkNavigation: const CustomerNavigation(index: 0),
    children: [
      if (EdenDesktopLayout.enabled(context))
        CustomerDesktopOverview(
          bookings: ref.watch(bookingsProvider),
          onExplore: () => context.push('/explore-services'),
          onProperties: () => context.push('/properties'),
        )
      else ...[
        Builder(
          builder: (context) {
            final name = ref
                .watch(authProvider)
                .maybeWhen(
                  authenticated: (user) => user.name.trim().split(' ').first,
                  orElse: () => 'there',
                );
            final active = ref
                .watch(bookingsProvider)
                .where(
                  (job) => ![
                    JobStatus.searching,
                    JobStatus.completed,
                    JobStatus.cancelled,
                  ].contains(job.status),
                )
                .firstOrNull;
            return Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  'Hi, $name',
                  style: Theme.of(context).textTheme.headlineLarge,
                ),
                const SizedBox(height: 8),
                Text(
                  'What can we help with today?',
                  style: Theme.of(context).textTheme.bodySmall,
                ),
                if (active != null) ...[
                  const SizedBox(height: 16),
                  GlassCard(
                    solid: true,
                    raised: true,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Text(
                          'Active order',
                          style: Theme.of(context).textTheme.titleMedium,
                        ),
                        const SizedBox(height: 12),
                        Row(
                          children: [
                            Container(
                              padding: const EdgeInsets.all(12),
                              decoration: BoxDecoration(
                                color: const Color(0xFFEAF6DF),
                                borderRadius: BorderRadius.circular(12),
                              ),
                              child: const Icon(
                                Icons.home_repair_service_outlined,
                                color: Color(0xFF356B19),
                              ),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    active.service.label,
                                    style: Theme.of(context)
                                        .textTheme
                                        .titleMedium,
                                  ),
                                  const SizedBox(height: 4),
                                  Text(
                                    active.status.label,
                                    style: Theme.of(context)
                                        .textTheme
                                        .bodySmall,
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 16),
                        FilledButton.icon(
                          onPressed: () =>
                              context.push('/bookings/${active.id}'),
                          icon: const Icon(Icons.location_on_outlined),
                          label: const Text('Track order'),
                        ),
                      ],
                    ),
                  ),
                ],
              ],
            );
          },
        ),
        FilledButton.icon(
          onPressed: () => context.push('/explore-services'),
          icon: const Icon(Icons.grid_view_rounded),
          label: const Text('Explore services'),
        ),
      ],
      CustomerBookingTabs(
        bookings: ref.watch(bookingsProvider),
        onOpen: (booking) => context.push('/bookings/${booking.id}'),
        onRefresh: () => ref.read(bookingsProvider.notifier).refresh(),
        onBrowse: () => context.push('/explore-services'),
      ),
      if (!EdenDesktopLayout.enabled(context))
        SecondaryButton(
          onPressed: () => context.push('/properties'),
          icon: Icons.home_work_outlined,
          label: 'Manage properties',
        ),
    ],
  );
}
