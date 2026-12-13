import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';

import '../../../../core/network/api_client.dart';
import '../../../auth/providers/auth_provider.dart';
import '../../../auth/domain/auth_state.dart';
import '../../marketplace.dart';
import 'customer_quotation.dart';
import 'contractor_workspace.dart';
import 'marketplace_screens.dart' show MarketPage;

String _notificationTime(Map<String, dynamic> item) {
  final at = DateTime.tryParse(item['createdAt']?.toString() ?? '');
  return at == null
      ? ''
      : '\n${DateFormat('MMM d, h:mm a').format(at.toLocal())}';
}

final notificationInboxProvider =
    FutureProvider.autoDispose<List<Map<String, dynamic>>>((ref) async {
      final account = ref
          .watch(authProvider)
          .maybeWhen(
            authenticated: (user) => (user.id, user.role),
            orElse: () => null,
          );
      if (account == null) return [];
      final timer = Timer(const Duration(seconds: 3), ref.invalidateSelf);
      ref.onDispose(timer.cancel);
      final response = await ref.watch(apiClientProvider).get('/notifications');
      return ((response.data as Map)['items'] as List)
          .map((item) => Map<String, dynamic>.from(item as Map))
          .toList();
    });

class NotificationInboxBell extends ConsumerWidget {
  const NotificationInboxBell({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final signedIn = ref
        .watch(authProvider)
        .maybeWhen(authenticated: (_) => true, orElse: () => false);
    if (!signedIn) return const SizedBox.shrink();
    final inbox = ref.watch(notificationInboxProvider);
    final unread =
        inbox.value?.where((item) => item['readAt'] == null).length ?? 0;
    return IconButton(
      tooltip: inbox.hasError
          ? 'Notifications · refresh to retry'
          : unread > 0
          ? 'Notifications, $unread unread'
          : 'Notifications',
      onPressed: () => context.push('/notifications'),
      icon: Badge(
        isLabelVisible: unread > 0,
        label: Text(unread > 99 ? '99+' : '$unread'),
        backgroundColor: Theme.of(context).colorScheme.secondary,
        textColor: Theme.of(context).colorScheme.onSecondary,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 250),
          width: 40,
          height: 40,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: unread > 0
                ? Theme.of(context).colorScheme.primary
                : Colors.transparent,
            boxShadow: unread > 0
                ? [
                    BoxShadow(
                      color: Theme.of(context).colorScheme.primary
                          .withValues(alpha: 0.3),
                      blurRadius: 12,
                      spreadRadius: 2,
                    ),
                  ]
                : null,
          ),
          child: Icon(
            unread > 0
                ? Icons.notifications_active_rounded
                : Icons.notifications_none_rounded,
            color: unread > 0 ? Theme.of(context).colorScheme.onPrimary : null,
          ),
        ),
      ),
    );
  }
}

class NotificationInboxScreen extends ConsumerStatefulWidget {
  const NotificationInboxScreen({super.key});
  @override
  ConsumerState<NotificationInboxScreen> createState() =>
      _NotificationInboxScreenState();
}

class _NotificationInboxScreenState
    extends ConsumerState<NotificationInboxScreen> {
  String _category = 'all';
  String? _error;
  bool _opening = false;
  Future<void> _open(Map<String, dynamic> item) async {
    if (_opening) return;
    setState(() {
      _opening = true;
      _error = null;
    });
    try {
      await ref
          .read(apiClientProvider)
          .post(
            '/notifications/read',
            data: {
              'ids': [item['id']],
            },
          );
      ref.invalidate(notificationInboxProvider);
      ref.invalidate(contractorWorkspaceProvider);
      if (mounted) await context.push(item['path'] as String);
    } catch (_) {
      if (mounted) {
        setState(
          () => _error = 'Could not open this notification. Please try again.',
        );
      }
    } finally {
      if (mounted) setState(() => _opening = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final inbox = ref.watch(notificationInboxProvider);
    final customer = ref
        .watch(authProvider)
        .maybeWhen(
          authenticated: (user) => user.role == 'customer',
          orElse: () => false,
        );
    return MarketPage(
      title: 'Notifications',
      dark: true,
      children: [
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final tab in <String, String>{
              'all': 'All',
              'quotations': customer ? 'Quotations' : 'Estimates',
              if (!customer) ...{
                'projects': 'Projects',
                'tasks': 'Tasks',
                'schedules': 'Schedule',
              },
              'jobs': 'Job assignments & updates',
            }.entries)
              ChoiceChip(
                label: Text(
                  '${tab.value}${inbox.asData == null ? '' : ' (${inbox.asData!.value.where((item) => (tab.key == 'all' || item['category'] == tab.key) && item['readAt'] == null).length})'}',
                ),
                selected: _category == tab.key,
                onSelected: (_) => setState(() => _category = tab.key),
              ),
          ],
        ),
        if (_error != null)
          Text(
            _error!,
            style: TextStyle(color: Theme.of(context).colorScheme.error),
          ),
        inbox.when(
          loading: () => const Center(child: CircularProgressIndicator()),
          error: (_, _) => Column(
            children: [
              const Text('Could not load notifications.'),
              TextButton(
                onPressed: () => ref.invalidate(notificationInboxProvider),
                child: const Text('Try again'),
              ),
            ],
          ),
          data: (items) {
            final visible = items
                .where(
                  (item) => _category == 'all' || item['category'] == _category,
                )
                .toList();
            if (visible.isEmpty) {
              return const Padding(
                padding: EdgeInsets.all(24),
                child: Text(
                  'You’re all caught up. New quotations and job updates will appear here.',
                ),
              );
            }
            return Column(
              children: [
                for (final item in visible)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: Card(
                      child: ListTile(
                        contentPadding: const EdgeInsets.all(16),
                        isThreeLine: true,
                        leading: Badge(
                          isLabelVisible: item['readAt'] == null,
                          backgroundColor: Theme.of(context)
                              .colorScheme
                              .primary,
                          child: Icon(
                            item['category'] == 'quotations'
                                ? Icons.request_quote_outlined
                                : Icons.assignment_outlined,
                          ),
                        ),
                        title: Text(item['title'] as String),
                        subtitle: Text(
                          'Request #${item['bookingId']}\n${item['message']}${_notificationTime(item)}',
                        ),
                        trailing: const Icon(Icons.chevron_right),
                        onTap: _opening ? null : () => _open(item),
                      ),
                    ),
                  ),
              ],
            );
          },
        ),
      ],
    );
  }
}

class QuotationDetailScreen extends ConsumerWidget {
  const QuotationDetailScreen({super.key, required this.id});
  final int id;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final booking = ref
        .watch(bookingsProvider)
        .where((booking) => booking.id == id)
        .firstOrNull;
    return MarketPage(
      title: 'Review quotation',
      dark: true,
      children: [
        NotificationReadScope(bookingId: id, category: 'quotations'),
        if (booking == null) ...[
          const Text('Loading your request…'),
          TextButton(
            onPressed: () => ref.read(bookingsProvider.notifier).refresh(),
            child: const Text('Refresh request'),
          ),
        ] else if (booking.project['customerQuotation'] is Map)
          CustomerQuotationCard(booking: booking)
        else
          const Text('No quotation is available for this request yet.'),
      ],
    );
  }
}

/// Opening a job directly also clears its inbox notices, without clearing a
/// quotation that has not been opened. Chat keeps its existing read tracking.
class NotificationReadScope extends ConsumerStatefulWidget {
  const NotificationReadScope({
    super.key,
    required this.bookingId,
    required this.category,
  });
  final int bookingId;
  final String category;
  @override
  ConsumerState<NotificationReadScope> createState() =>
      _NotificationReadScopeState();
}

class _NotificationReadScopeState extends ConsumerState<NotificationReadScope> {
  final _sent = <String>{};
  @override
  Widget build(BuildContext context) {
    final items = ref.watch(notificationInboxProvider).asData?.value ?? [];
    final ids = items
        .where(
          (item) =>
              item['bookingId'] == widget.bookingId &&
              item['category'] == widget.category &&
              item['readAt'] == null &&
              !_sent.contains(item['id']),
        )
        .map((item) => item['id'] as String)
        .take(100)
        .toList();
    if (ids.isNotEmpty) {
      WidgetsBinding.instance.addPostFrameCallback((_) async {
        if (!mounted || ModalRoute.of(context)?.isCurrent == false) return;
        _sent.addAll(ids);
        try {
          await ref
              .read(apiClientProvider)
              .post('/notifications/read', data: {'ids': ids});
          if (mounted) ref.invalidate(notificationInboxProvider);
        } catch (_) {
          _sent.removeAll(ids);
        }
      });
    }
    return const SizedBox.shrink();
  }
}
