import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/widgets/glass_controls.dart';
import '../../marketplace.dart';

class CustomerQuotationCard extends ConsumerStatefulWidget {
  const CustomerQuotationCard({super.key, required this.booking});
  final Booking booking;
  @override
  ConsumerState<CustomerQuotationCard> createState() =>
      _CustomerQuotationCardState();
}

class _CustomerQuotationCardState extends ConsumerState<CustomerQuotationCard> {
  bool _busy = false;
  String? _error;
  Widget _photo(String label, dynamic value) {
    Widget image = const Text('No photo');
    if (value is String) {
      try {
        image = Image.memory(
          base64Decode(value),
          height: 150,
          fit: BoxFit.contain,
          errorBuilder: (_, _, _) => const Text('Photo unavailable'),
        );
      } catch (_) {
        image = const Text('Photo unavailable');
      }
    }
    return Padding(
      padding: const EdgeInsets.only(top: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [Text(label), image],
      ),
    );
  }

  Future<void> _review(String decision, String id) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    final ok = await ref
        .read(bookingsProvider.notifier)
        .reviewQuotation(widget.booking.id, id, decision);
    if (mounted) {
      setState(() {
        _busy = false;
        if (!ok) {
          _error = 'Could not submit your decision. Refresh and try again.';
        }
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final q = widget.booking.project['customerQuotation'];
    if (q is! Map) return const SizedBox.shrink();
    final pending = q['status'] == 'pending';
    final patch = q['patch'] as Map? ?? {};
    final properties = patch['property'] as Map? ?? {};
    final snapshot =
        q['snapshot'] as Map? ?? {...widget.booking.project, ...patch};
    final fields = <String, String>{
      'contactName': 'Contact name',
      'contactPhone': 'Phone',
      'purpose': 'Purpose',
      'projectStatus': 'Project status',
      'startTimeframe': 'Start timeframe',
      'scheduledDate': 'Service date',
      'notes': 'Instructions',
      'additionalComments': 'Additional comments',
    };
    String display(dynamic value) {
      if (value == null) return 'Not provided';
      if (value is bool) return value ? 'Yes' : 'No';
      if (value is List) return value.map(display).join(', ');
      if (value is Map) {
        return value.entries
            .map((e) => '${e.key}: ${display(e.value)}')
            .join(' · ');
      }
      return value.toString();
    }

    return GlassCard(
      solid: true,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            widget.booking.service.label,
            style: Theme.of(context).textTheme.headlineSmall,
          ),
          const SizedBox(height: 8),
          Text(
            'Service request #${widget.booking.id}',
            style: Theme.of(context).textTheme.bodyMedium,
          ),
          const SizedBox(height: 16),
          Text(
            'Quotation ${q['number']} · ${q['status']}',
            style: Theme.of(context).textTheme.titleLarge,
          ),
          if (q['lineItems'] is List) ...[
            const SizedBox(height: 16),
            for (final item in q['lineItems'] as List)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 8),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(child: Text(item['name'] as String)),
                    const SizedBox(width: 16),
                    Text(
                      'CAD ${((item['priceCents'] as num) / 100).toStringAsFixed(2)}',
                    ),
                  ],
                ),
              ),
            const Divider(),
            Text(
              'Quotation total: CAD ${((q['totalCents'] as num) / 100).toStringAsFixed(2)}',
              style: Theme.of(context).textTheme.titleLarge,
            ),
          ],
          if (q['budgetCents'] is num && q['lineItems'] is! List)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 12),
              child: Text(
                'Proposed budget: CAD ${((q['budgetCents'] as num) / 100).toStringAsFixed(2)}',
                style: Theme.of(context).textTheme.titleMedium,
              ),
            ),
          if (q['note'] is String && (q['note'] as String).isNotEmpty)
            Text(q['note'] as String),
          const SizedBox(height: 16),
          Text(
            'Your quotation details',
            style: Theme.of(context).textTheme.titleMedium,
          ),
          for (final entry in <String, String>{
            'contactName': 'Contact name',
            'contactPhone': 'Contact phone',
            'purpose': 'Project purpose',
            'projectStatus': 'Project status',
            'startTimeframe': 'Start timeframe',
            'notes': 'Instructions',
            'additionalComments': 'Additional comments',
          }.entries)
            Padding(
              padding: const EdgeInsets.only(top: 12),
              child: Text('${entry.value}\n${display(snapshot[entry.key])}'),
            ),
          Padding(
            padding: const EdgeInsets.only(top: 12),
            child: Text(
              'Project address\n${display((snapshot['property'] as Map?)?['address'] ?? widget.booking.property.fullAddress)}',
            ),
          ),
          if (snapshot['questionnaire'] is Map &&
              (snapshot['questionnaire'] as Map)['answers'] is List)
            for (final answer
                in (snapshot['questionnaire'] as Map)['answers'] as List)
              if (answer is Map)
                Padding(
                  padding: const EdgeInsets.only(top: 12),
                  child: Text(
                    '${display(answer['label'])}\n${display(answer['value'])}',
                  ),
                ),
          const SizedBox(height: 12),
          ExpansionTile(
            title: const Text('View changes from your request'),
            children: [
              for (final field in fields.entries)
                if (patch.containsKey(field.key))
                  Padding(
                    padding: const EdgeInsets.only(top: 12),
                    child: Text(
                      '${field.value}\nCurrent: ${display(widget.booking.project[field.key])}\nProposed: ${display(patch[field.key])}',
                    ),
                  ),
              for (final field in properties.entries)
                if (field.key == 'photo') ...[
                  _photo(
                    'Current property photo',
                    (widget.booking.project['property'] as Map?)?['photo'],
                  ),
                  _photo('Proposed property photo', field.value),
                ] else
                  Padding(
                    padding: const EdgeInsets.only(top: 12),
                    child: Text(
                      'Property ${field.key}\nCurrent: ${display((widget.booking.project['property'] as Map?)?[field.key])}\nProposed: ${display(field.value)}',
                    ),
                  ),
              if (patch.containsKey('referencePhoto')) ...[
                _photo(
                  'Current reference photo',
                  widget.booking.project['referencePhoto'],
                ),
                _photo('Proposed reference photo', patch['referencePhoto']),
              ],
            ],
          ),
          if (!pending)
            Padding(
              padding: const EdgeInsets.only(top: 16),
              child: Text(
                q['status'] == 'approved'
                    ? 'You approved this quotation. Admin can now arrange contractor assignment.'
                    : 'You rejected this quotation. Waiting for an updated quotation.',
              ),
            ),
          if (pending) ...[
            const SizedBox(height: 16),
            const Text(
              'Review the proposed details before making your decision. Your existing request stays in effect while you review.',
            ),
            const SizedBox(height: 12),
            FilledButton(
              onPressed: _busy
                  ? null
                  : () => _review('approve', q['id'] as String),
              child: Text(_busy ? 'Saving…' : 'Approve quotation'),
            ),
            OutlinedButton(
              onPressed: _busy
                  ? null
                  : () => _review('reject', q['id'] as String),
              child: const Text('Reject quotation'),
            ),
          ],
          if (_error != null)
            Text(
              _error!,
              style: TextStyle(color: Theme.of(context).colorScheme.error),
            ),
        ],
      ),
    );
  }
}
