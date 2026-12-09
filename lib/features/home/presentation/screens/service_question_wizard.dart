import 'package:go_router/go_router.dart';
import 'package:latlong2/latlong.dart';

import '../../../auth/providers/auth_provider.dart';
import '../../../auth/domain/auth_state.dart';
import '../../../auth/data/repositories/auth_repository.dart';
import '../../marketplace.dart';
import 'property_map.dart';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/network/api_client.dart';

/// A request draft only: nothing is submitted until the final step is confirmed.
class ServiceQuestionWizard extends ConsumerStatefulWidget {
  const ServiceQuestionWizard({
    super.key,
    required this.serviceId,
    required this.serviceName,
    required this.initial,
    this.directRequest = false,
  });
  final bool directRequest;
  final String serviceId, serviceName;
  final Map<String, dynamic> initial;
  @override
  ConsumerState<ServiceQuestionWizard> createState() =>
      _ServiceQuestionWizardState();
}

class _ServiceQuestionWizardState extends ConsumerState<ServiceQuestionWizard> {
  List<Map<String, dynamic>>? questions;
  final answers = <String, dynamic>{};
  final form = GlobalKey<FormState>();
  int index = 0, version = 0;
  String? failure;
  bool loading = true;
  LatLng? projectPin;
  Map<String, dynamic>? previousLocation;
  bool savingLocation = false;
  int addressRevision = 0;
  String? locationMessage;
  bool submitting = false;
  String? submissionError;
  bool returned = false;
  bool reviewing = false;
  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    setState(() {
      loading = true;
      failure = null;
    });
    try {
      final response = await ref
          .read(apiClientProvider)
          .get('/services/${widget.serviceId}/questions');
      final data = Map<String, dynamic>.from(response.data as Map);
      final rows = (data['questions'] as List)
          .map((q) => Map<String, dynamic>.from(q as Map))
          .toList();
      for (final q in rows) {
        final value = widget.initial[q['id']];
        answers[q['id']] = q['type'] == 'checkbox'
            ? (value is List ? List<String>.from(value) : <String>[])
            : value is String
            ? value
            : '';
      }
      if (widget.directRequest &&
          !rows.any((q) => q['id'] == 'projectAddress')) {
        rows.add({
          'id': 'projectAddress',
          'label': 'What is your project address?',
          'type': 'text',
          'required': true,
          'options': <String>[],
          'system': true,
        });
        answers['projectAddress'] = '';
      }
      if (widget.directRequest) {
        try {
          final saved = await ref
              .read(apiClientProvider)
              .get('/request-location');
          if (saved.data['location'] is Map) {
            previousLocation = Map<String, dynamic>.from(
              saved.data['location'] as Map,
            );
            answers['projectAddress'] = previousLocation!['address'];
            final pin = previousLocation!['pin'] as Map;
            projectPin = LatLng(
              (pin['latitude'] as num).toDouble(),
              (pin['longitude'] as num).toDouble(),
            );
          }
        } catch (_) {
          locationMessage = 'Your previous location could not load. You can enter a new address and map pin.';
        }
      }
      // Required account and budget inputs cannot disappear from a valid request.
      for (final field in [
        ('contactName', 'Tell us your name'),
        ('contactPhone', 'What is your phone number?'),
        ('budget', 'What is your estimated budget in CAD?'),
      ]) {
        if (!rows.any((q) => q['id'] == field.$1)) {
          rows.add({
            'id': field.$1,
            'label': field.$2,
            'type': 'text',
            'required': true,
            'options': <String>[],
            'system': true,
          });
        }
        if (field.$1 == 'budget') {
          answers[field.$1] =
              widget.initial['estimatedBudgetCents'] is int &&
                  (widget.initial['estimatedBudgetCents'] as int) > 0
              ? ((widget.initial['estimatedBudgetCents'] as int) / 100)
                    .toStringAsFixed(2)
              : '';
        } else {
          answers[field.$1] = widget.initial[field.$1] ?? '';
        }
      }
      if (mounted) {
        setState(() {
          questions = rows;
          version = data['version'] as int;
          loading = false;
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() {
          loading = false;
          failure = 'Could not load the service questions. Check your connection and try again.';
        });
      }
    }
  }

  String? validate(Map<String, dynamic> q) {
    final id = q['id'] as String, value = answers[id];
    if ((q['required'] == true ||
            ['contactName', 'contactPhone', 'budget'].contains(id)) &&
        (value == null ||
            value is String && value.trim().isEmpty ||
            value is List && value.isEmpty)) {
      return 'Please answer this question.';
    }
    if (widget.directRequest &&
        id == 'projectAddress' &&
        (value is! String || value.trim().length < 3 || projectPin == null)) {
      return 'Enter the project address and select its map pin.';
    }
    if (value is String) {
      if (value.length > 2000) return 'Use no more than 2,000 characters.';
      if (id == 'contactName' &&
          (value.trim().length < 2 || value.length > 80)) {
        return 'Enter a name between 2 and 80 characters.';
      }
      if (id == 'contactPhone' &&
          (!RegExp(r'^\+?[0-9][0-9 -]*$').hasMatch(value) ||
              !RegExp(r'^\d{7,15}$')
                  .hasMatch(value.replaceAll(RegExp(r'[+ -]'), '')))) {
        return 'Enter a phone number with 7 to 15 digits.';
      }
      if (id == 'contactEmail' &&
          value.isNotEmpty &&
          !RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(value)) {
        return 'Enter a valid email address.';
      }
      if (id == 'budget' &&
          (!RegExp(r'^\d{1,7}(\.\d{1,2})?$').hasMatch(value) ||
              double.tryParse(value) == null ||
              double.parse(value) <= 0 ||
              double.parse(value) > 1000000)) {
        return 'Enter a CAD amount greater than zero, up to 1,000,000.00.';
      }
    }
    return null;
  }

  Future<void> next() async {
    if (returned || savingLocation) return;
    if (!(form.currentState?.validate() ?? false)) return;
    if (widget.directRequest && questions![index]['id'] == 'projectAddress') {
      final step = index;
      setState(() {
        savingLocation = true;
        locationMessage = null;
      });
      try {
        final response = await ref
            .read(apiClientProvider)
            .post(
              '/request-location',
              data: {
                'address': answers['projectAddress'],
                'pin': {
                  'latitude': projectPin!.latitude,
                  'longitude': projectPin!.longitude,
                },
              },
            );
        previousLocation = Map<String, dynamic>.from(
          response.data['location'] as Map,
        );
      } catch (error) {
        if (mounted) setState(() => locationMessage = apiError(error));
        return;
      } finally {
        if (mounted) setState(() => savingLocation = false);
      }
      if (!mounted || index != step) return;
    }
    if (index < questions!.length - 1) {
      setState(() => index++);
      return;
    }
    FocusScope.of(context).unfocus();
    setState(() => reviewing = true);
  }

  Future<void> submitReviewedRequest() async {
    if (returned || !reviewing || submitting) return;
    final configured = {
      for (final q in questions!)
        if (q['system'] != true) q['id'] as String: answers[q['id']],
    };
    String text(String key, String fallback) {
      final v = answers[key];
      return v is List
          ? v.join(', ')
          : v is String && v.trim().isNotEmpty
          ? v.trim()
          : fallback;
    }

    final budget = (answers['budget'] as String).split('.');
    final result = <String, dynamic>{
      'questionnaireVersion': version,
      'serviceAnswers': configured,
      'contactName': text('contactName', ''),
      'contactPhone': text('contactPhone', ''),
      'purpose': text('purpose', 'Not provided'),
      'projectStatus': text('projectStatus', 'Just researching'),
      'startTimeframe': text('startTimeframe', 'Flexible'),
      'additionalComments': text('additionalComments', ''),
      'estimatedBudgetCents':
          int.parse(budget[0]) * 100 +
          int.parse(budget.length > 1 ? budget[1].padRight(2, '0') : '0'),
    };
    if (!widget.directRequest) {
      returned = true;
      Navigator.pop(context, result);
      return;
    }
    setState(() {
      submitting = true;
      submissionError = null;
    });
    try {
      await ref
          .read(apiClientProvider)
          .post(
            '/bookings',
            data: {
              ...result,
              'service': widget.serviceId,
              'questionnaireOnly': true,
              'requestLocation': {
                'address': answers['projectAddress'],
                'pin': {
                  'latitude': projectPin!.latitude,
                  'longitude': projectPin!.longitude,
                },
              },
              'notes': '',
              'referencePhoto': null,
            },
          );
      if (!mounted) return;
      returned = true;
      ref.invalidate(bookingsProvider);
      context.go('/bookings');
    } catch (error) {
      if (mounted) setState(() => submissionError = apiError(error));
    } finally {
      if (mounted) setState(() => submitting = false);
    }
  }

  String reviewValue(String id) {
    final value = answers[id];
    if (id == 'budget') return 'CAD ${value ?? ''}';
    if (value is List) return value.isEmpty ? 'Not provided' : value.join(', ');
    return value is String && value.trim().isNotEmpty ? value : 'Not provided';
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final q = questions == null ? null : questions![index];
    return Scaffold(
      appBar: AppBar(
        leading: IconButton(
          icon: const Icon(Icons.close),
          tooltip: 'Back to booking',
          onPressed: () => Navigator.pop(context),
        ),
        title: Text(widget.serviceName),
      ),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 760),
            child: Column(
              children: [
                if (loading)
                  const Expanded(
                    child: Center(child: CircularProgressIndicator()),
                  )
                else if (failure != null)
                  Expanded(
                    child: Padding(
                      padding: const EdgeInsets.all(24),
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Text(failure!),
                          const SizedBox(height: 16),
                          FilledButton(
                            onPressed: load,
                            child: const Text('Retry questions'),
                          ),
                        ],
                      ),
                    ),
                  )
                else if (reviewing) ...[
                  if (submissionError != null)
                    Padding(
                      padding: const EdgeInsets.all(16),
                      child: Text(
                        submissionError!,
                        style: TextStyle(color: theme.colorScheme.error),
                      ),
                    ),
                  Expanded(
                    child: SingleChildScrollView(
                      padding: const EdgeInsets.all(24),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Text(
                            'Review your request',
                            style: theme.textTheme.headlineSmall?.copyWith(
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          const SizedBox(height: 12),
                          const Text(
                            'Check your answers below. Your request has not been submitted yet.',
                          ),
                          const SizedBox(height: 24),
                          if (widget.initial['scheduledDate'] != null)
                            Text(
                              'Service date: ${widget.initial['scheduledDate']}',
                            ),
                          if (widget.initial['bookingType'] != null)
                            Text(
                              'Request type: ${widget.initial['bookingType'] == 'long_term' ? 'Long-term' : 'One-time'}',
                            ),
                          if ((widget.initial['notes'] as String? ?? '')
                              .isNotEmpty)
                            Text('Instructions: ${widget.initial['notes']}'),
                          const SizedBox(height: 16),
                          for (var step = 0; step < questions!.length; step++)
                            Padding(
                              padding: const EdgeInsets.only(bottom: 12),
                              child: Card(
                                child: Padding(
                                  padding: const EdgeInsets.all(16),
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.stretch,
                                    children: [
                                      Row(
                                        crossAxisAlignment:
                                            CrossAxisAlignment.start,
                                        children: [
                                          Expanded(
                                            child: Text(
                                              questions![step]['label']
                                                  as String,
                                              style: theme.textTheme.titleSmall,
                                            ),
                                          ),
                                          TextButton(
                                            onPressed: () {
                                              setState(() {
                                                index = step;
                                                reviewing = false;
                                              });
                                            },
                                            child: const Text('Edit'),
                                          ),
                                        ],
                                      ),
                                      Text(
                                        reviewValue(
                                          questions![step]['id'] as String,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            ),
                        ],
                      ),
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.all(24),
                    child: Row(
                      children: [
                        Expanded(
                          child: OutlinedButton(
                            onPressed: () {
                              setState(() => reviewing = false);
                            },
                            child: const Text('Previous'),
                          ),
                        ),
                        const SizedBox(width: 16),
                        Expanded(
                          child: FilledButton(
                            key: const ValueKey('confirm-request'),
                            onPressed: submitting
                                ? null
                                : submitReviewedRequest,
                            child: Text(
                              submitting ? 'Submitting…' : 'Submit request',
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ] else ...[
                  Padding(
                    padding: const EdgeInsets.fromLTRB(24, 16, 24, 16),
                    child: Row(
                      children: [
                        const Expanded(child: Text('Project details')),
                        Text('${index + 1} of ${questions!.length}'),
                      ],
                    ),
                  ),
                  Expanded(
                    child: SingleChildScrollView(
                      padding: const EdgeInsets.fromLTRB(24, 8, 24, 32),
                      child: Form(
                        key: form,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            Text(
                              q!['label'] as String,
                              style: theme.textTheme.headlineSmall?.copyWith(
                                fontWeight: FontWeight.w700,
                                height: 1.3,
                              ),
                            ),
                            const SizedBox(height: 32),
                            if (q['id'] == 'budget')
                              const Padding(
                                padding: EdgeInsets.only(bottom: 16),
                                child: Text(
                                  'Your project manager or contractor will discuss the final price with you.',
                                ),
                              ),
                            if (widget.directRequest &&
                                q['id'] == 'projectAddress') ...[
                              if (previousLocation != null)
                                Card(
                                  child: Padding(
                                    padding: const EdgeInsets.all(16),
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.stretch,
                                      children: [
                                        Text(
                                          'Your previous location',
                                          style: theme.textTheme.titleSmall,
                                        ),
                                        const SizedBox(height: 8),
                                        Text(
                                          previousLocation!['address']
                                              as String,
                                        ),
                                        const SizedBox(height: 12),
                                        Wrap(
                                          spacing: 12,
                                          runSpacing: 8,
                                          children: [
                                            FilledButton.tonal(
                                              onPressed: savingLocation
                                                  ? null
                                                  : () {
                                                      setState(() {
                                                        answers['projectAddress'] =
                                                            previousLocation!['address'];
                                                        final pin =
                                                            previousLocation!['pin']
                                                                as Map;
                                                        projectPin = LatLng(
                                                          (pin['latitude']
                                                                  as num)
                                                              .toDouble(),
                                                          (pin['longitude']
                                                                  as num)
                                                              .toDouble(),
                                                        );
                                                        addressRevision++;
                                                        locationMessage = null;
                                                      });
                                                    },
                                              child: const Text(
                                                'Use this location',
                                              ),
                                            ),
                                            OutlinedButton(
                                              onPressed: savingLocation
                                                  ? null
                                                  : () {
                                                      setState(() {
                                                        answers['projectAddress'] =
                                                            '';
                                                        projectPin = null;
                                                        addressRevision++;
                                                        locationMessage = null;
                                                      });
                                                    },
                                              child: const Text(
                                                'Enter a new location',
                                              ),
                                            ),
                                          ],
                                        ),
                                      ],
                                    ),
                                  ),
                                ),
                              if (locationMessage != null)
                                Padding(
                                  padding: const EdgeInsets.only(bottom: 12),
                                  child: Text(locationMessage!),
                                ),

                              SizedBox(
                                height: 48,
                                child: OutlinedButton.icon(
                                  icon: const Icon(Icons.place_outlined),
                                  label: Text(
                                    projectPin == null
                                        ? 'Choose location on map'
                                        : 'Change map pin',
                                  ),
                                  onPressed: () async {
                                    final pin = await showDialog<LatLng>(
                                      context: context,
                                      builder: (_) => AlertDialog(
                                        title: const Text('Project location'),
                                        scrollable: true,
                                        content: SizedBox(
                                          width: 560,
                                          child: PropertyMap(
                                            initial:
                                                projectPin ??
                                                const LatLng(43.6532, -79.3832),
                                            editable: true,
                                            locateOnOpen: projectPin == null,
                                          ),
                                        ),
                                      ),
                                    );
                                    if (mounted && pin != null) {
                                      setState(() => projectPin = pin);
                                    }
                                  },
                                ),
                              ),
                              const SizedBox(height: 12),
                              if (projectPin != null)
                                const Padding(
                                  padding: EdgeInsets.only(bottom: 16),
                                  child: Text(
                                    'Map pin selected. Enter the project address below.',
                                  ),
                                ),
                            ],
                            if (q['type'] == 'text')
                              TextFormField(
                                key: ValueKey('${q['id']}-$addressRevision'),
                                enabled: !savingLocation,
                                initialValue: answers[q['id']] as String,
                                autofocus: false,
                                maxLines: q['id'] == 'additionalComments'
                                    ? 5
                                    : 1,
                                maxLength: q['id'] == 'purpose'
                                    ? 500
                                    : q['id'] == 'contactName'
                                    ? 80
                                    : q['id'] == 'contactPhone'
                                    ? 35
                                    : q['id'] == 'budget'
                                    ? 10
                                    : 2000,
                                keyboardType: q['id'] == 'budget'
                                    ? const TextInputType.numberWithOptions(
                                        decimal: true,
                                      )
                                    : q['id'] == 'contactPhone'
                                    ? TextInputType.phone
                                    : q['id'] == 'contactEmail'
                                    ? TextInputType.emailAddress
                                    : TextInputType.text,
                                decoration: InputDecoration(
                                  labelText: q['id'] == 'budget'
                                      ? 'Customer budget (CAD)'
                                      : 'Your answer',
                                  alignLabelWithHint: true,
                                ),
                                onChanged: (value) => answers[q['id']] = value,
                                validator: (_) => validate(q),
                              )
                            else
                              FormField<dynamic>(
                                key: ValueKey(q['id']),
                                validator: (_) => validate(q),
                                builder: (state) => RadioGroup<String>(
                                  groupValue: q['type'] == 'radio'
                                      ? answers[q['id']] as String
                                      : null,
                                  onChanged: (value) {
                                    setState(() => answers[q['id']] = value!);
                                    state.didChange(value);
                                  },
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      for (final option
                                          in (q['options'] as List)
                                              .cast<String>())
                                        Padding(
                                          padding: const EdgeInsets.only(
                                            bottom: 16,
                                          ),
                                          child: q['type'] == 'checkbox'
                                              ? CheckboxListTile(
                                                  contentPadding:
                                                      EdgeInsets.zero,
                                                  controlAffinity:
                                                      ListTileControlAffinity
                                                          .leading,
                                                  title: Text(option),
                                                  value:
                                                      (answers[q['id']] as List)
                                                          .contains(option),
                                                  onChanged: (checked) {
                                                    setState(() {
                                                      final selected =
                                                          List<String>.from(
                                                            answers[q['id']]
                                                                as List,
                                                          );
                                                      checked == true
                                                          ? selected.add(option)
                                                          : selected.remove(
                                                              option,
                                                            );
                                                      answers[q['id']] =
                                                          selected;
                                                    });
                                                    state.didChange(
                                                      answers[q['id']],
                                                    );
                                                  },
                                                )
                                              : RadioListTile<String>(
                                                  contentPadding:
                                                      EdgeInsets.zero,
                                                  title: Text(option),
                                                  value: option,
                                                ),
                                        ),
                                      if (state.hasError)
                                        Text(
                                          state.errorText!,
                                          style: TextStyle(
                                            color: theme.colorScheme.error,
                                          ),
                                        ),
                                    ],
                                  ),
                                ),
                              ),
                          ],
                        ),
                      ),
                    ),
                  ),
                  LinearProgressIndicator(
                    value: (index + 1) / questions!.length,
                  ),
                  Padding(
                    padding: const EdgeInsets.all(24),
                    child: Row(
                      children: [
                        Expanded(
                          child: OutlinedButton(
                            onPressed: index == 0
                                ? () => Navigator.pop(context)
                                : () {
                                    setState(() => index--);
                                  },
                            child: const Text('Previous'),
                          ),
                        ),
                        const SizedBox(width: 16),
                        Expanded(
                          child: FilledButton(
                            onPressed: savingLocation ? null : next,
                            child: Text(
                              savingLocation
                                  ? 'Saving location…'
                                  : index == questions!.length - 1
                                  ? 'Review request'
                                  : 'Next',
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class DirectServiceRequestScreen extends ConsumerWidget {
  const DirectServiceRequestScreen({super.key, required this.service});
  final Service service;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final account = ref
        .watch(authProvider)
        .maybeWhen(authenticated: (user) => user, orElse: () => null);
    return ServiceQuestionWizard(
      key: ValueKey(service.name),
      serviceId: service.name,
      serviceName: service.label,
      directRequest: true,
      initial: {
        'contactName': account?.name ?? '',
        'contactEmail': account?.email ?? '',
        'contactPhone': ref.read(registrationDetailsProvider).phone,
      },
    );
  }
}
