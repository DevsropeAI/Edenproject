import 'dart:convert';

import 'package:flutter/foundation.dart';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/widgets/glass_controls.dart';
import '../../../../core/widgets/desktop_workspace.dart';
import '../../marketplace.dart';

class AdminJobUpdatesBanner extends StatelessWidget {
  const AdminJobUpdatesBanner({
    super.key,
    required this.jobs,
    required this.onOpen,
  });
  final List<Booking> jobs;
  final ValueChanged<Booking> onOpen;
  @override
  Widget build(BuildContext context) {
    final updates = jobs.where((job) => job.hasUnreadAdminUpdate).toList();
    if (updates.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(top: EdenSpacing.screen),
      child: GlassCard(
        key: const Key('admin-job-updates-banner'),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                const Icon(
                  Icons.notification_important_outlined,
                  color: EdenDarkColors.highlight,
                ),
                const SizedBox(width: EdenSpacing.sm),
                Expanded(
                  child: Text(
                    'Jobs updated by admin (${updates.length})',
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                ),
              ],
            ),
            const SizedBox(height: EdenSpacing.sm),
            const Text(
              'Open the job to see what changed. Accepted jobs still need your approval before proposed changes apply.',
            ),
            Wrap(
              spacing: EdenSpacing.sm,
              runSpacing: EdenSpacing.sm,
              children: [
                for (final job in updates)
                  TextButton(
                    onPressed: () => onOpen(job),
                    child: Text(
                      '${job.service.label} #${job.id} · ${job.hasPendingAdminUpdate ? 'Review update' : 'View update'}',
                    ),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

/// Read highlights are independent of approval: opening details clears the
/// highlight, while a pending proposal still requires an explicit decision.
class ContractorAdminUpdateReader extends ConsumerStatefulWidget {
  const ContractorAdminUpdateReader({
    super.key,
    required this.booking,
    required this.child,
    this.enabled = true,
  });
  final Booking booking;
  final Widget child;
  final bool enabled;
  @override
  ConsumerState<ContractorAdminUpdateReader> createState() =>
      _ContractorAdminUpdateReaderState();
}

class _ContractorAdminUpdateReaderState
    extends ConsumerState<ContractorAdminUpdateReader>
    with WidgetsBindingObserver {
  bool visible = true, reading = false;
  String? confirmed;
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    final state = WidgetsBinding.instance.lifecycleState;
    visible =
        state == null ||
        state == AppLifecycleState.resumed ||
        (kIsWeb && state == AppLifecycleState.inactive);
  }

  @override
  void didUpdateWidget(covariant ContractorAdminUpdateReader oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.booking.id != widget.booking.id) confirmed = null;
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (mounted) {
      setState(
        () => visible =
            state == AppLifecycleState.resumed ||
            (kIsWeb && state == AppLifecycleState.inactive),
      );
    }
  }

  Future<void> read() async {
    final booking = widget.booking, id = booking.adminUpdateNoticeId;
    if (!mounted ||
        !widget.enabled ||
        !visible ||
        reading ||
        id == null ||
        id == confirmed ||
        !booking.hasUnreadAdminUpdate ||
        ModalRoute.of(context)?.isCurrent != true) {
      return;
    }
    reading = true;
    var success = false;
    try {
      await ref
          .read(bookingsProvider.notifier)
          .markAdminUpdateRead(booking.id, id);
      if (mounted && widget.booking.id == booking.id) confirmed = id;
      success = true;
    } catch (_) {
      /* Keep the highlight and retry on the next ordinary refresh. */
    } finally {
      reading = false;
      if (mounted &&
          success &&
          widget.booking.hasUnreadAdminUpdate &&
          widget.booking.adminUpdateNoticeId != id) {
        setState(() {});
      }
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (widget.enabled && ModalRoute.of(context)?.isCurrent == true) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) read();
      });
    }
    return widget.child;
  }
}

class AdminJobUpdateNotice extends StatelessWidget {
  const AdminJobUpdateNotice({super.key, required this.booking});
  final Booking booking;
  @override
  Widget build(BuildContext context) {
    if (!booking.hasPendingAdminUpdate) return const SizedBox.shrink();
    return GlassCard(
      key: Key('admin-update-${booking.id}'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Icon(
                Icons.notification_important_outlined,
                color: EdenDarkColors.accent,
              ),
              const SizedBox(width: EdenSpacing.sm),
              Expanded(
                child: Text(
                  'Admin changed this job',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
              ),
            ],
          ),
          const SizedBox(height: EdenSpacing.sm),
          const Text(
            'Review and approve the new details, or reject the changes and leave this job. Until then, the existing details stay in effect.',
          ),
          const SizedBox(height: EdenSpacing.gap),
          FilledButton.icon(
            onPressed: () => showDialog<String>(
              context: context,
              builder: (_) => _AdminUpdateDialog(booking: booking),
            ),
            icon: const Icon(Icons.rate_review_outlined),
            label: const Text('Review admin changes'),
          ),
        ],
      ),
    );
  }
}

class _AdminUpdateDialog extends ConsumerStatefulWidget {
  const _AdminUpdateDialog({required this.booking});
  final Booking booking;
  @override
  ConsumerState<_AdminUpdateDialog> createState() => _AdminUpdateDialogState();
}

class _AdminUpdateDialogState extends ConsumerState<_AdminUpdateDialog> {
  bool busy = false;
  String? error;
  Future<void> decide(String decision) async {
    if (busy) return;
    if (decision == 'reject') {
      final confirmed = await showDialog<bool>(
        context: context,
        builder: (dialog) => AlertDialog(
          title: const Text('Reject changes and leave this job?'),
          content: Text(
            widget.booking.bookingType == 'long_term'
                ? 'The updated request returns to admin for reassignment. You will lose access to this job.'
                : 'The updated job becomes available to other contractors. You will lose access to this job.',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialog, false),
              child: const Text('Keep reviewing'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(dialog, true),
              child: const Text('Reject and leave job'),
            ),
          ],
        ),
      );
      if (!mounted || confirmed != true) return;
    }
    setState(() {
      busy = true;
      error = null;
    });
    final navigation = decision == 'reject' ? GoRouter.of(context) : null;
    try {
      final ok = await ref
          .read(bookingsProvider.notifier)
          .reviewAdminUpdate(
            widget.booking.id,
            widget.booking.pendingAdminUpdate!['id'] as String,
            decision,
          );
      if (!mounted) return;
      if (ok) {
        Navigator.pop(context, decision);
        navigation?.go('/contractor-home');
      } else {
        setState(
          () => error = 'Could not save your decision. The job may have changed. Close this review and open the latest update.',
        );
      }
    } catch (_) {
      if (mounted) {
        setState(
          () => error = 'Could not save your decision. Check your connection and try again.',
        );
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final booking = widget.booking;
    final patch = Map<String, dynamic>.from(
      booking.pendingAdminUpdate!['patch'] as Map,
    );
    final original = {
      ...booking.project,
      'service': booking.service.name,
      'serviceTitle': booking.service.label,
      'scheduledDate': booking.scheduledDate,
      'notes': booking.notes,
      'property': {
        'name': booking.property.name,
        'address': booking.property.fullAddress,
        'size': booking.property.size,
        'type': booking.property.type,
        'notes': booking.property.notes,
        'measurements': booking.property.measurements,
        'pin': booking.property.pin == null
            ? null
            : {
                'latitude': booking.property.pin!.latitude,
                'longitude': booking.property.pin!.longitude,
              },
        'photo': booking.property.photo == null
            ? null
            : base64Encode(booking.property.photo!),
      },
      'referencePhoto': booking.referencePhoto == null
          ? null
          : base64Encode(booking.referencePhoto!),
    };
    const labels = {
      'contactName': 'Contact name',
      'contactPhone': 'Phone',
      'purpose': 'Purpose',
      'projectStatus': 'Project status',
      'startTimeframe': 'Start timeframe',
      'estimatedBudgetCents': 'Customer budget',
      'additionalComments': 'Additional comments',
      'notes': 'Instructions',
      'scheduledDate': 'Service date',
      'serviceTitle': 'Service',
      'referencePhoto': 'Reference photo',
      'property.name': 'Property name',
      'property.address': 'Address',
      'property.type': 'Property type',
      'property.size': 'Property size',
      'property.notes': 'Property instructions',
      'property.photo': 'Property photo',
      'property.pin': 'Property pin',
      'property.measurements.driveway': 'Driveway',
      'property.measurements.walkway': 'Walkway',
      'property.measurements.frontYard': 'Front yard',
      'property.measurements.backyard': 'Backyard',
      'property.measurements.frontYardSize': 'Front yard size',
      'property.measurements.backyardSize': 'Backyard size',
    };
    final changes = <(String, dynamic, dynamic)>[];
    void collect(Map change, Map before, [String prefix = '']) {
      for (final entry in change.entries) {
        final key = '$prefix${entry.key}';
        if (key == 'date' || key == 'service') continue;
        if (entry.value is Map && key != 'property.pin') {
          collect(
            entry.value as Map,
            before[entry.key] is Map ? before[entry.key] as Map : {},
            '$key.',
          );
        } else if (jsonEncode(entry.value) != jsonEncode(before[entry.key])) {
          changes.add((key, before[entry.key], entry.value));
        }
      }
    }

    collect(patch, original);
    String value(String key, dynamic v) {
      if (v == null || v == '') return 'Not provided';
      if (key == 'estimatedBudgetCents') {
        return 'CAD ${((v as num) / 100).toStringAsFixed(2)}';
      }
      if (key.endsWith('Photo') || key.endsWith('.photo')) {
        return 'Photo attached';
      }
      if (v is bool) return v ? 'Yes' : 'No';
      if (v is Map) return '${v['latitude']}, ${v['longitude']}';
      return v.toString();
    }

    Widget content(String key, dynamic v) => Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(value(key, v)),
        if ((key == 'referencePhoto' || key == 'property.photo') && v is String)
          Padding(
            padding: const EdgeInsets.only(top: EdenSpacing.sm),
            child: Image.memory(
              base64Decode(v),
              height: 120,
              fit: BoxFit.contain,
              errorBuilder: (_, _, _) =>
                  const Text('Photo preview unavailable'),
            ),
          ),
      ],
    );
    final mobile = !EdenDesktopLayout.enabled(context);
    final reviewLater = TextButton(
      onPressed: busy ? null : () => Navigator.pop(context, false),
      child: const Text('Review later'),
    );
    final reject = OutlinedButton(
      onPressed: busy ? null : () => decide('reject'),
      child: const Text('Reject and leave job'),
    );
    final approve = FilledButton(
      onPressed: busy ? null : () => decide('approve'),
      child: const Text('Approve changes'),
    );
    return AlertDialog(
      constraints: const BoxConstraints(maxWidth: 900),
      title: Text('Review admin changes · Job #${booking.id}'),
      content: SizedBox(
        width: 800,
        height: MediaQuery.sizeOf(context).height * (mobile ? .44 : .6),
        child: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text(
                'Approval applies these changes to your job. Your recorded progress, chat and work photos stay intact. The budget is an estimate, not a payment or final price.',
              ),
              if (mobile) ...[
                const SizedBox(height: EdenSpacing.gap),
                DecoratedBox(
                decoration: BoxDecoration(
                  color: EdenDarkColors.highlight.withValues(alpha: .24),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: const Padding(
                  padding: EdgeInsets.all(12),
                  child: Text('Your current job details stay in effect until you approve.'),
                ),
                ),
              ],
              const SizedBox(height: EdenSpacing.screen),
              for (final change in changes)
                Padding(
                  padding: const EdgeInsets.only(bottom: EdenSpacing.screen),
                  child: GlassCard(
                    solid: true,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Text(
                          labels[change.$1] ?? change.$1,
                          style: Theme.of(context).textTheme.titleMedium,
                        ),
                        const SizedBox(height: EdenSpacing.sm),
                        Container(
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color: Theme.of(context).colorScheme.surfaceContainerLow,
                            borderRadius: BorderRadius.circular(12),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              Text(
                                'Current',
                                style: Theme.of(context).textTheme.labelLarge,
                              ),
                              const SizedBox(height: 8),
                              content(change.$1, change.$2),
                            ],
                          ),
                        ),
                        const SizedBox(height: 12),
                        Container(
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color: const Color(0xFFEAF6DF),
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(
                              color: const Color(0xFFD5EAC5),
                            ),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              Text(
                                'Proposed',
                                style: Theme.of(context).textTheme.labelLarge?.copyWith(
                                  color: const Color(0xFF356B19),
                                ),
                              ),
                              const SizedBox(height: 8),
                              content(change.$1, change.$3),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              if (error != null)
                Text(
                  error!,
                  style: const TextStyle(color: EdenDarkColors.error),
                ),
              if (busy) const LinearProgressIndicator(),
            ],
          ),
        ),
      ),
      actions: mobile
          ? [SizedBox(width: 800, child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [approve, const SizedBox(height: 8), reject, reviewLater],
            ))]
          : [reviewLater, reject, approve],
    );
  }
}
