import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../auth/providers/auth_provider.dart';
import '../../../auth/domain/auth_state.dart';
import '../../../../core/widgets/glass_controls.dart';
import '../../marketplace.dart';

class CustomerQuotationAlerts extends ConsumerWidget {
  const CustomerQuotationAlerts({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final customer = ref.watch(authProvider).maybeWhen(
      authenticated: (user) => user.role == 'customer', orElse: () => false);
    if (!customer) return const SizedBox.shrink();
    final pending = ref.watch(bookingsProvider).where((booking) =>
      booking.project['customerQuotation'] is Map &&
      (booking.project['customerQuotation'] as Map)['status'] == 'pending');
    return Column(children: [for (final booking in pending)
      Padding(padding: const EdgeInsets.only(bottom: 12), child: GlassCard(solid: true,
        child: ListTile(
          leading: const Icon(Icons.request_quote_outlined),
          title: Text('Quotation ready · ${booking.service.label}'),
          subtitle: Text('Request #${booking.id} · Review the proposed price and details.'),
          trailing: const Icon(Icons.chevron_right),
          onTap: () => context.push('/bookings/${booking.id}'),
        ))),
    ]);
  }
}

class CustomerQuotationCard extends ConsumerStatefulWidget {
  const CustomerQuotationCard({super.key, required this.booking});
  final Booking booking;
  @override
  ConsumerState<CustomerQuotationCard> createState() => _CustomerQuotationCardState();
}

class _CustomerQuotationCardState extends ConsumerState<CustomerQuotationCard> {
  bool _busy = false;
  String? _error;
  Widget _photo(String label, dynamic value) {
    Widget image = const Text('No photo');
    if (value is String) {
      try { image = Image.memory(base64Decode(value), height: 150, fit: BoxFit.contain,
        errorBuilder: (_, _, _) => const Text('Photo unavailable')); }
      catch (_) { image = const Text('Photo unavailable'); }
    }
    return Padding(padding: const EdgeInsets.only(top: 12), child: Column(
      crossAxisAlignment: CrossAxisAlignment.start, children: [Text(label), image]));
  }
  Future<void> _review(String decision, String id) async {
    setState(() { _busy = true; _error = null; });
    final ok = await ref.read(bookingsProvider.notifier).reviewQuotation(widget.booking.id, id, decision);
    if (mounted) setState(() { _busy = false; if (!ok) _error = 'Could not submit your decision. Refresh and try again.'; });
  }
  @override
  Widget build(BuildContext context) {
    final q = widget.booking.project['customerQuotation'];
    if (q is! Map) return const SizedBox.shrink();
    final pending = q['status'] == 'pending';
    final patch = q['patch'] as Map? ?? {};
    final properties = patch['property'] as Map? ?? {};
    final fields = <String, String>{'contactName':'Contact name','contactPhone':'Phone','purpose':'Purpose','projectStatus':'Project status','startTimeframe':'Start timeframe','scheduledDate':'Service date','notes':'Instructions','additionalComments':'Additional comments'};
    String display(dynamic value) {
      if (value == null) return 'Not provided';
      if (value is bool) return value ? 'Yes' : 'No';
      if (value is Map) return value.entries.map((e) => '${e.key}: ${display(e.value)}').join(' · ');
      return value.toString();
    }
    return GlassCard(solid: true, child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Text('Quotation ${q['number']} · ${q['status']}', style: Theme.of(context).textTheme.titleLarge),
      if (q['budgetCents'] is num) Padding(padding: const EdgeInsets.symmetric(vertical: 12), child: Text('Proposed budget: CAD ${((q['budgetCents'] as num) / 100).toStringAsFixed(2)}', style: Theme.of(context).textTheme.titleMedium)),
      if (q['note'] is String && (q['note'] as String).isNotEmpty) Text(q['note'] as String),
      for (final field in fields.entries) if (patch.containsKey(field.key)) Padding(padding: const EdgeInsets.only(top: 12), child: Text('${field.value}\nCurrent: ${display(widget.booking.project[field.key])}\nProposed: ${display(patch[field.key])}')),
      for (final field in properties.entries)
        if (field.key == 'photo') ...[
          _photo('Current property photo', (widget.booking.project['property'] as Map?)?['photo']),
          _photo('Proposed property photo', field.value),
        ] else Padding(padding: const EdgeInsets.only(top: 12), child: Text('Property ${field.key}\nCurrent: ${display((widget.booking.project['property'] as Map?)?[field.key])}\nProposed: ${display(field.value)}')),
      if (patch.containsKey('referencePhoto')) ...[
        _photo('Current reference photo', widget.booking.project['referencePhoto']),
        _photo('Proposed reference photo', patch['referencePhoto']),
      ],
      if (pending) ...[
        const SizedBox(height: 16),
        const Text('Review the proposed details before making your decision. Your existing request stays in effect while you review.'),
        const SizedBox(height: 12),
        FilledButton(onPressed: _busy ? null : () => _review('approve', q['id'] as String), child: Text(_busy ? 'Saving…' : 'Approve quotation')),
        OutlinedButton(onPressed: _busy ? null : () => _review('reject', q['id'] as String), child: const Text('Reject quotation')),
      ],
      if (_error != null) Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
    ]));
  }
}
