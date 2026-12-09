import 'package:flutter/material.dart';

import '../../marketplace.dart';

String customerRequestStage(Booking booking) {
  if (booking.status != JobStatus.searching) return booking.status.label;
  if (booking.dispatchStatus == 'assigned') {
    return 'Contractor assigned · awaiting acceptance';
  }
  final quotation = booking.project['customerQuotation'];
  if (quotation is Map) {
    if (quotation['status'] == 'pending') {
      return 'Quotation received · pending your approval';
    }
    if (quotation['status'] == 'approved') {
      return 'Waiting for contractor assignment';
    }
    if (quotation['status'] == 'rejected') {
      return 'Waiting for a revised quotation';
    }
  }
  return 'Waiting for quotation';
}

class RequestProgress extends StatelessWidget {
  const RequestProgress({super.key, required this.booking});
  final Booking booking;
  @override
  Widget build(BuildContext context) {
    final quotation = booking.project['customerQuotation'];
    final approved = quotation is Map && quotation['status'] == 'approved';
    final assigned = booking.dispatchStatus == 'assigned';
    final pending = quotation is Map && quotation['status'] == 'pending';
    final current = booking.status != JobStatus.searching
        ? 3 + booking.status.index
        : assigned
        ? 3
        : approved
        ? 2
        : pending
        ? 1
        : 0;
    final stages = [
      'Waiting for quotation',
      'Quotation approval',
      'Waiting for contractor assignment',
      'Contractor assigned',
      ...JobStatus.values
          .where(
            (status) =>
                status != JobStatus.searching && status != JobStatus.cancelled,
          )
          .map((status) => status.label),
    ];
    return Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            customerRequestStage(booking),
            style: Theme.of(context).textTheme.titleMedium,
          ),
          const SizedBox(height: 16),
          for (var index = 0; index < stages.length; index++)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 8),
              child: Row(
                children: [
                  Icon(
                    index < current || booking.status == JobStatus.completed
                        ? Icons.check_circle
                        : index == current
                        ? Icons.radio_button_checked
                        : Icons.radio_button_unchecked,
                    color: index <= current
                        ? Theme.of(context).colorScheme.primary
                        : Theme.of(context).colorScheme.outline,
                  ),
                  const SizedBox(width: 12),
                  Expanded(child: Text(stages[index])),
                ],
              ),
            ),
        ],
      ),
    );
  }
}
