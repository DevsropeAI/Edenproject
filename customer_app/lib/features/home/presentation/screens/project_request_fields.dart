import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../../core/theme/app_spacing.dart';

const projectTypes = [
  'Deck building',
  'Fence installation',
  'Hardscaping',
  'Paver installation',
  'Driveway construction',
  'Walkway construction',
  'Retaining wall',
  'Landscaping',
  'Other',
];
const projectServices = [
  'Construction service',
  'Installation',
  'Repair',
  'Maintenance',
  'Other',
];
const projectStatuses = [
  'Ready to hire',
  'Thinking, consultation first',
  'Planning and budgeting',
  'Just researching',
  'Project already in progress',
];
const projectStarts = [
  'As soon as possible',
  'Within a week',
  'Within a month',
  'Within 3 months',
  'Flexible',
  'Within six months',
  'Within a year',
];

class ProjectRequestDraft {
  ProjectRequestDraft({
    Map<String, dynamic> initial = const {},
    String name = '',
    String phone = '',
  }) {
    for (final key in [
      'contactName',
      'contactPhone',
      'projectTypeOther',
      'purpose',
      'additionalComments',
    ]) {
      fields[key] = TextEditingController(
        text:
            initial[key] as String? ??
            (key == 'contactName'
                ? name
                : key == 'contactPhone'
                ? phone
                : ''),
      );
    }
    fields['budget'] = TextEditingController(
      text: initial['estimatedBudgetCents'] is num
          ? ((initial['estimatedBudgetCents'] as num) / 100).toStringAsFixed(2)
          : '',
    );
    type = initial['projectType'] as String?;
    status = initial['projectStatus'] as String?;
    start = initial['startTimeframe'] as String?;
    services.addAll((initial['projectServices'] as List? ?? []).cast<String>());
  }
  final form = GlobalKey<FormState>();
  final fields = <String, TextEditingController>{};
  String? type, status, start;
  final services = <String>{};
  Map<String, dynamic> get value {
    final parts = fields['budget']!.text.trim().split('.');
    final cents =
        (int.tryParse(parts.first) ?? 0) * 100 +
        (int.tryParse(parts.length > 1 ? parts[1].padRight(2, '0') : '0') ?? 0);
    return {
      for (final e in fields.entries)
        if (e.key != 'budget') e.key: e.value.text.trim(),
      'projectType': type,
      'projectStatus': status,
      'startTimeframe': start,
      'projectServices': services.toList(),
      'estimatedBudgetCents': cents,
    };
  }

  bool validate() => form.currentState?.validate() ?? false;
  void dispose() {
    for (final c in fields.values) { c.dispose(); }
  }
}

class ProjectRequestFields extends StatefulWidget {
  const ProjectRequestFields({super.key, required this.draft});
  final ProjectRequestDraft draft;
  @override
  State<ProjectRequestFields> createState() => _ProjectRequestFieldsState();
}

class _ProjectRequestFieldsState extends State<ProjectRequestFields> {
  @override
  Widget build(BuildContext context) {
    final d = widget.draft;
    Widget field(
      String key,
      String label,
      int max, {
      bool required = true,
      int lines = 1,
      String? helper,
    }) => TextFormField(
      key:ValueKey(key),
      controller: d.fields[key],
      maxLength: max,
      maxLines: lines,
      keyboardType: key == 'contactPhone'
          ? TextInputType.phone
          : key == 'budget'
          ? const TextInputType.numberWithOptions(decimal: true)
          : TextInputType.text,
      decoration: InputDecoration(
        labelText: label,
        helperText: helper,
        helperMaxLines: 3,
      ),
      validator: (raw) {
        final v = raw?.trim() ?? '';
        if (required && v.isEmpty) { return 'This field is required.'; }
        if (v.length > max) { return 'Use no more than $max characters.'; }
        if (key == 'contactName' && v.length < 2) {
          return 'Enter at least 2 characters.'; }
        if (key == 'contactPhone' &&
            (!RegExp(r'^\+?[0-9][0-9 -]*$').hasMatch(v) ||
                !RegExp(r'^\d{7,15}$')
                    .hasMatch(v.replaceAll(RegExp(r'[+ -]'), '')))) {
          return 'Enter 7–15 digits; an optional leading + is allowed.'; }
        if (key == 'budget' &&
            (!RegExp(r'^\d+(\.\d{1,2})?$').hasMatch(v) ||
                (double.tryParse(v) ?? 0) <= 0 ||
                (double.tryParse(v) ?? 0) > 1000000)) {
          return 'Enter CAD 0.01 to 1,000,000.00, with up to two decimals.'; }
        return null;
      },
    );
    Widget dropdown(
      String label,
      String? value,
      List<String> choices,
      ValueChanged<String?> change,
    ) => DropdownButtonFormField<String>(
      key:ValueKey(label),
      initialValue: value,
      isExpanded: true,
      decoration: InputDecoration(labelText: label),
      items: [
        for (final v in {...choices, if(value!=null)value}) DropdownMenuItem(value: v, child: Text(v,overflow:TextOverflow.ellipsis)),
      ],
      onChanged: change,
      validator: (v) => v == null ? 'Choose an option.' : null,
    );
    final children = <Widget>[
      field('contactName', 'Full name', 80),
      field('contactPhone', 'Phone number', 35),
      /*
      dropdown(
        'Project type',
        d.type,
        projectTypes,
        (v) => setState(() => d.type = v),
      ),
      if (d.type == 'Other')
        field('projectTypeOther', 'Other project type', 120),
      */
      field('purpose', 'Purpose of this project', 500, lines: 3),
      /*
      FormField<bool>(
        validator: (_) =>
            d.services.isEmpty ? 'Choose at least one service.' : null,
        builder: (state) => Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('Service(s) you are looking for'),
            Wrap(
              spacing: EdenSpacing.sm,
              runSpacing: EdenSpacing.sm,
              children: [
                for (final s in projectServices)
                  FilterChip(
                    label: Text(s),
                    selected: d.services.contains(s),
                    onSelected: (v) => setState(() {
                      v ? d.services.add(s) : d.services.remove(s);
                      state.didChange(v);
                    }),
                  ),
              ],
            ),
            if (state.hasError)
              Text(
                state.errorText!,
                style: TextStyle(color: Theme.of(context).colorScheme.error),
              ),
          ],
        ),
      ),
      dropdown(
        */
      dropdown(
        'Current status of this project',
        d.status,
        projectStatuses,
        (v) => setState(() => d.status = v),
      ),
      dropdown(
        'When do you need to start?',
        d.start,
        projectStarts,
        (v) => setState(() => d.start = v),
      ),
      field(
        'budget',
        'Estimated budget (CAD)',
        12,
        helper: 'Your project manager or contractor will discuss the final price with you.',
      ),
      field(
        'additionalComments',
        'Additional comments (optional)',
        2000,
        required: false,
        lines: 3,
      ),
    ];
    return Form(
      key: d.form,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (final child in children)
            Padding(
              padding: const EdgeInsets.only(bottom: EdenSpacing.screen),
              child: child,
            ),
        ],
      ),
    );
  }
}

class ProjectRequestDetails extends StatelessWidget {
  const ProjectRequestDetails({
    super.key,
    required this.answers,
    this.showPrivate = true,
    this.showCall = false,
  });
  final Map<String, dynamic> answers;
  final bool showPrivate;
  final bool showCall;
  @override
  Widget build(BuildContext context) {
    String value(String key) {
      final v = answers[key];
      return v is List
          ? v.join(', ')
          : v?.toString().trim().isNotEmpty == true
          ? v.toString()
          : 'Not provided';
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        for (final e in {
          
          
          'purpose': 'Purpose',
          
          'projectStatus': 'Project status',
          'startTimeframe': 'Start timeframe',
          if (showPrivate) ...{
            'contactName': 'Contact name',
            'contactPhone': 'Phone',
            // additional comments are now shown before acceptance (see below)
          },
        }.entries)
          if (e.key != 'projectTypeOther' || answers['projectType'] == 'Other')
            Padding(
              padding: const EdgeInsets.only(bottom: EdenSpacing.sm),
              child: Text('${e.value}: ${value(e.key)}'),
            ),
        if(answers['quotationLineItems'] is List) ...[
          const Text('Approved quotation services'),
          for(final item in answers['quotationLineItems'] as List) Padding(padding:const EdgeInsets.only(bottom:12),child:Text('${item['name']}: CAD ${((item['priceCents'] as num)/100).toStringAsFixed(2)}')),
        ],
        if(showPrivate && answers['questionnaire'] is Map)
          for(final answer in ((answers['questionnaire'] as Map)['answers'] as List? ?? []))
            Padding(padding:const EdgeInsets.only(bottom:12),child:Text('${answer['label']}: ${answer['value'] is List ? (answer['value'] as List).join(', ') : answer['value'].toString().isEmpty ? 'Not provided' : answer['value']}')),
        if (showPrivate && showCall && answers['contactPhone'] is String)
          TextButton.icon(
            onPressed: () async {
              final uri = Uri(
                scheme: 'tel',
                path: (answers['contactPhone'] as String).replaceAll(
                  RegExp(r'[ -]'),
                  '',
                ),
              );
              bool opened=false;
              try { opened=await launchUrl(uri); } catch (_) { opened=false; }
              if (!opened && context.mounted) {
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(
                    content: Text('Calling is unavailable on this device.'),
                  ),
                ); }
            },
            icon: const Icon(Icons.call_outlined),
            label: const Text('Call customer'),
          ),
      ],
    );
  }
}
