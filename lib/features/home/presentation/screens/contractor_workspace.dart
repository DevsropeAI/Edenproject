import 'dart:async';

import 'contractor_time_clock.dart';

import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../../../../core/network/api_client.dart';
import '../../../auth/providers/auth_provider.dart';
import '../../../auth/domain/auth_state.dart';

final contractorWorkspaceProvider =
    FutureProvider.autoDispose<List<Map<String, dynamic>>>((ref) async {
      final accountId = ref.watch(activeAccountIdProvider);
      final timer = Timer(const Duration(seconds: 15), ref.invalidateSelf);
      ref.onDispose(timer.cancel);
      final response = await ref
          .watch(apiClientProvider)
          .get('/contractor-workspace');
      if (response.data['account'] is Map &&
          response.data['account']['id'] != accountId) {
        throw StateError(
          'The server account does not match your login. Sign out and sign in again.',
        );
      }
      return (response.data['records'] as List)
          .map((r) => Map<String, dynamic>.from(r as Map))
          .toList();
    });

List<Map<String, dynamic>> _maps(dynamic value) => value is List
    ? value.whereType<Map>().map((v) => Map<String, dynamic>.from(v)).toList()
    : [];
Map<String, dynamic> _map(dynamic value) =>
    value is Map ? Map<String, dynamic>.from(value) : {};
String _label(dynamic value) => (value ?? '').toString();
String _status(dynamic value) => _label(value).replaceAll('_', ' ');
String _time(dynamic value) {
  final parsed = DateTime.tryParse(_label(value));
  return parsed == null
      ? 'Not scheduled'
      : DateFormat('EEE, MMM d · h:mm a').format(parsed.toLocal());
}

class ContractorWorkList extends ConsumerStatefulWidget {
  const ContractorWorkList({super.key, required this.section});
  final String section;
  @override
  ConsumerState<ContractorWorkList> createState() => _ContractorWorkListState();
}

class _ContractorWorkListState extends ConsumerState<ContractorWorkList> {
  String _scope = 'active';
  String _search = '';
  String _taskFilter = 'all';
  String get section => widget.section;
  @override
  void didUpdateWidget(covariant ContractorWorkList oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.section != widget.section) {
      _scope = 'active';
      _search = '';
    }
  }

  @override
  Widget build(BuildContext context) => ref
      .watch(contractorWorkspaceProvider)
      .when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (_, _) => Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Text(
                  'Could not load your assigned work. Please try again.',
                  textAlign: TextAlign.center,
                ),
                TextButton(
                  onPressed: () => ref.invalidate(contractorWorkspaceProvider),
                  child: const Text('Retry'),
                ),
              ],
            ),
          ),
        ),
        data: (records) {
          final taskView = section == 'Tasks' || section == 'Schedule';
          final entries = taskView
              ? [
                  for (final record in records)
                    for (final task in _maps(record['tasks']))
                      {'record': record, 'task': task},
                ]
              : [
                  for (final record in records)
                    if (section == 'Estimates'
                        ? record['quotation'] != null
                        : record['stage'] ==
                              (section == 'Projects' || _scope == 'converted'
                                  ? 'project'
                                  : 'lead'))
                      {'record': record},
                ];
          if (taskView) {
            entries.sort(
              (a, b) =>
                  _label(_map(a['task'])['startsAt'])
                      .compareTo(_label(_map(b['task'])['startsAt'])),
            );
          }
          entries.removeWhere((entry) {
            final r = _map(entry['record']);
            final t = _map(entry['task']);
            return (taskView &&
                    _taskFilter != 'all' &&
                    t['status'] != _taskFilter) ||
                ![
                  r['title'],
                  r['customerName'],
                  r['id'],
                  t['title'],
                  _map(_map(r['request'])['property'])['address'],
                ].join(' ').toLowerCase().contains(_search.toLowerCase());
          });
          return RefreshIndicator(
            onRefresh: () async {
              ref.invalidate(contractorWorkspaceProvider);
              try {
                await ref.read(contractorWorkspaceProvider.future);
              } catch (_) {}
            },
            child: ListView.separated(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.all(16),
              itemCount: entries.length + 1,
              separatorBuilder: (_, _) => const SizedBox(height: 12),
              itemBuilder: (context, index) {
                if (index == 0) {
                  final email = ref
                      .watch(authProvider)
                      .maybeWhen(
                        authenticated: (user) => user.email,
                        orElse: () => '',
                      );
                  final converted = records
                      .where((r) => r['stage'] == 'project')
                      .length;
                  return Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if (email.isNotEmpty)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 12),
                          child: Text(
                            'Signed in as $email',
                            style: const TextStyle(
                              fontSize: 11,
                              color: Color(0xFF7B8277),
                            ),
                          ),
                        ),
                      if (section == 'Leads') ...[
                        Row(
                          children: [
                            Expanded(
                              child: ChoiceChip(
                                label: Text(
                                  'Active leads (${records.where((r) => r['stage'] == 'lead').length})',
                                ),
                                selected: _scope == 'active',
                                onSelected: (_) =>
                                    setState(() => _scope = 'active'),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: ChoiceChip(
                                label: Text('Converted ($converted)'),
                                selected: _scope == 'converted',
                                onSelected: (_) =>
                                    setState(() => _scope = 'converted'),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 14),
                      ],
                      TextField(
                        key: ValueKey(section),
                        decoration: InputDecoration(
                          hintText: 'Search ${section.toLowerCase()}…',
                          prefixIcon: const Icon(Icons.search, size: 19),
                          isDense: true,
                          filled: true,
                          fillColor: const Color(0xFFF7F8F5),
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(8),
                            borderSide: const BorderSide(
                              color: Color(0xFFE3E6DF),
                            ),
                          ),
                        ),
                        onChanged: (value) => setState(() => _search = value),
                      ),
                      const SizedBox(height: 16),
                      if (taskView) ...[
                        SingleChildScrollView(
                          scrollDirection: Axis.horizontal,
                          child: Row(
                            children: [
                              for (final status in [
                                'all',
                                'scheduled',
                                'in_progress',
                                'completed',
                                'cancelled',
                              ])
                                Padding(
                                  padding: const EdgeInsets.only(right: 8),
                                  child: ChoiceChip(
                                    label: Text(_status(status)),
                                    selected: _taskFilter == status,
                                    onSelected: (_) =>
                                        setState(() => _taskFilter = status),
                                  ),
                                ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 12),
                      ],
                      Text(
                        '${entries.length} ${section == 'Leads' && _scope == 'converted' ? 'converted projects' : section.toLowerCase()}',
                        style: const TextStyle(
                          fontSize: 13,
                          color: Color(0xFF7B8277),
                        ),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        taskView
                            ? 'Assigned by your admin. Times below are shown in your device’s local time.'
                            : section == 'Leads'
                            ? 'Converted leads move to Projects. Use Converted above to find them here too.'
                            : 'Assigned by your admin. Pull down to refresh.',
                        style: const TextStyle(
                          fontSize: 12,
                          color: Color(0xFF7B8277),
                        ),
                      ),
                      if (entries.isEmpty)
                        Padding(
                          padding: const EdgeInsets.symmetric(vertical: 48),
                          child: Center(
                            child: Text(
                              section == 'Leads' && converted > 0
                                  ? 'No active leads. $converted converted project${converted == 1 ? '' : 's'} available in Converted or Projects.'
                                  : 'No ${section.toLowerCase()} assigned yet.',
                              textAlign: TextAlign.center,
                            ),
                          ),
                        ),
                    ],
                  );
                }
                final entry = entries[index - 1];
                final record = _map(entry['record']);
                final task = _map(entry['task']);
                final quotation = _map(record['quotation']);
                if (taskView)
                  return Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      TextButton.icon(
                        onPressed: () => Navigator.of(context).push(
                          MaterialPageRoute<void>(
                            builder: (_) => ContractorWorkDetail(
                              recordId: _label(record['id']),
                            ),
                          ),
                        ),
                        icon: const Icon(Icons.folder_outlined, size: 16),
                        label: Text(_label(record['title'])),
                      ),
                      ContractorTaskCard(
                        task: task,
                        recordId: _label(record['id']),
                      ),
                    ],
                  );
                return _WorkCard(
                  child: InkWell(
                    onTap: () => Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        builder: (_) => ContractorWorkDetail(
                          recordId: _label(record['id']),
                        ),
                      ),
                    ),
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Expanded(
                                child: Text(
                                  taskView
                                      ? _label(task['title'])
                                      : _label(record['title']),
                                  style: const TextStyle(
                                    fontSize: 16,
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                              ),
                              const Icon(Icons.chevron_right, size: 20),
                            ],
                          ),
                          const SizedBox(height: 8),
                          Text(
                            taskView
                                ? '${record['title']} · #${record['id']}'
                                : '${record['customerName']} · #${record['id']}',
                            style: const TextStyle(
                              fontSize: 13,
                              color: Color(0xFF7B8277),
                            ),
                          ),
                          const SizedBox(height: 8),
                          if (taskView) ...[
                            Text(
                              '${_time(task['startsAt'])}\nUntil ${_time(task['endsAt'])}',
                              style: const TextStyle(fontSize: 13),
                            ),
                            const SizedBox(height: 8),
                            _StatusPill(_status(task['status'])),
                          ] else ...[
                            if (_label(
                              _map(
                                _map(record['request'])['property'],
                              )['address'],
                            ).isNotEmpty)
                              Text(
                                _label(
                                  _map(
                                    _map(record['request'])['property'],
                                  )['address'],
                                ),
                                style: const TextStyle(fontSize: 13),
                              ),
                            const SizedBox(height: 8),
                            _StatusPill(
                              section == 'Estimates'
                                  ? 'Quotation ${_status(quotation['status'])}'
                                  : record['stage'] == 'project'
                                  ? '${record['workflowStatus'] ?? 'Open'} · ${_maps(record['tasks']).length} tasks'
                                  : _label(record['workflowStatus']).isEmpty
                                  ? 'New'
                                  : _label(record['workflowStatus']),
                            ),
                          ],
                        ],
                      ),
                    ),
                  ),
                );
              },
            ),
          );
        },
      );
}

class ContractorWorkDetail extends ConsumerStatefulWidget {
  const ContractorWorkDetail({super.key, required this.recordId});
  final String recordId;
  @override
  ConsumerState<ContractorWorkDetail> createState() =>
      _ContractorWorkDetailState();
}

class _ContractorWorkDetailState extends ConsumerState<ContractorWorkDetail> {
  String _view = 'Overview';
  String get recordId => widget.recordId;
  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: Colors.white,
    appBar: AppBar(
      title: const Text('Work details'),
      backgroundColor: Colors.white,
      surfaceTintColor: Colors.transparent,
      actions: [
        IconButton(
          tooltip: 'Refresh work',
          onPressed: () => ref.invalidate(contractorWorkspaceProvider),
          icon: const Icon(Icons.refresh),
        ),
      ],
    ),
    body: ref
        .watch(contractorWorkspaceProvider)
        .when(
          loading: () => const Center(child: CircularProgressIndicator()),
          error: (_, _) => Center(
            child: TextButton(
              onPressed: () => ref.invalidate(contractorWorkspaceProvider),
              child: const Text('Could not load work. Retry'),
            ),
          ),
          data: (records) {
            final record = records
                .where((r) => _label(r['id']) == recordId)
                .firstOrNull;
            if (record == null) {
              return const Center(
                child: Text('This work is no longer assigned to you.'),
              );
            }
            final request = _map(record['request']);
            final property = _map(request['property']);
            final quotation = _map(record['quotation']);
            if (_view == 'Schedule')
              return Column(
                children: [
                  _workNav(),
                  Expanded(child: ContractorSchedule(recordId: recordId)),
                ],
              );
            return RefreshIndicator(
              onRefresh: () async {
                ref.invalidate(contractorWorkspaceProvider);
                try {
                  await ref.read(contractorWorkspaceProvider.future);
                } catch (_) {}
              },
              child: ListView(
                padding: const EdgeInsets.all(20),
                physics: const AlwaysScrollableScrollPhysics(),
                children: [
                  Text(
                    _label(record['title']),
                    style: const TextStyle(
                      fontSize: 23,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    '${record['stage'] == 'project' ? 'Project' : 'Lead'} #$recordId · ${record['customerName']}',
                    style: const TextStyle(color: Color(0xFF7B8277)),
                  ),
                  const SizedBox(height: 10),
                  Text(
                    'Status: ${record['workflowStatus'] ?? (record['stage'] == 'project' ? 'Open' : 'New')}',
                    style: const TextStyle(
                      fontSize: 12,
                      color: Color(0xFF7B8277),
                    ),
                  ),
                  _workNav(),
                  const SizedBox(height: 20),
                  const Text(
                    'Assignments, project stages and schedules are managed by your admin.',
                    style: TextStyle(fontSize: 12, color: Color(0xFF7B8277)),
                  ),
                  if (_view == 'Overview') ...[
                    _infoCard('Customer', Icons.person_outline, [
                      _field(
                        'Name',
                        request['contactName'] ?? record['customerName'],
                      ),
                      _field('Phone', request['contactPhone']),
                    ]),
                    _infoCard('Property', Icons.location_on_outlined, [
                      _field('Address', property['address']),
                      _field('Property type', property['type']),
                      _field('Property instructions', property['notes']),
                    ]),
                    _infoCard('Scope of work', Icons.assignment_outlined, [
                      _field('Service', request['serviceTitle']),
                      _field('Purpose', request['purpose']),
                      _field('Start timeframe', request['startTimeframe']),
                      _field('Instructions', request['notes']),
                      _field(
                        'Additional comments',
                        request['additionalComments'],
                      ),
                      _field('Assignment note', record['assignmentNote']),
                      if (request['estimatedBudgetCents'] is num)
                        _field(
                          'Customer budget',
                          _money(
                            request['estimatedBudgetCents'],
                            request['currency'],
                          ),
                        ),
                      for (final answer in _maps(
                        _map(request['questionnaire'])['answers'],
                      ))
                        _field(
                          _label(answer['label']),
                          answer['value'] is List
                              ? (answer['value'] as List).join(', ')
                              : answer['value'],
                        ),
                    ]),
                    if (request['referencePhoto'] != null ||
                        property['photo'] != null)
                      _infoCard('Photos', Icons.photo_library_outlined, [
                        _photo(request['referencePhoto']),
                        _photo(property['photo']),
                      ]),
                  ],
                  if (_view == 'Estimates')
                    _section(
                      'Quotation',
                      quotation.isEmpty
                          ? [const Text('No quotation has been issued yet.')]
                          : [
                              _StatusPill(_status(quotation['status'])),
                              const SizedBox(height: 12),
                              _field('Revision', quotation['number']),
                              for (final line in _maps(quotation['lineItems']))
                                _field(
                                  _label(line['description'] ?? line['name']),
                                  _money(
                                    line['priceCents'] ??
                                        line['amountCents'] ??
                                        line['totalCents'],
                                    quotation['currency'],
                                  ),
                                ),
                              _field(
                                'Total',
                                _money(
                                  quotation['totalCents'],
                                  quotation['currency'],
                                ),
                              ),
                              _field('Quotation note', quotation['note']),
                            ],
                    ),
                  if (_view == 'Tasks')
                    _section('Project tasks', [
                      if (_maps(record['tasks']).isEmpty)
                        const Text('No tasks scheduled by admin yet.'),
                      for (final task in _maps(record['tasks']))
                        ContractorTaskCard(task: task, recordId: recordId),
                    ]),
                ],
              ),
            );
          },
        ),
  );
  Widget _workNav() => Padding(
    padding: const EdgeInsets.symmetric(vertical: 14),
    child: Row(
      children: [
        for (final e in <(String, IconData)>[
          ('Overview', Icons.dashboard_outlined),
          ('Tasks', Icons.format_list_bulleted),
          ('Schedule', Icons.segment),
          ('Estimates', Icons.calculate),
        ])
          Expanded(
            child: InkWell(
              onTap: () => setState(() => _view = e.$1),
              child: Column(
                children: [
                  Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: _view == e.$1
                          ? const Color(0xFFECEEE7)
                          : const Color(0xFFF7F7F4),
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: Icon(e.$2, size: 23),
                  ),
                  const SizedBox(height: 6),
                  Text(e.$1, style: const TextStyle(fontSize: 10)),
                ],
              ),
            ),
          ),
      ],
    ),
  );
}

Widget _infoCard(String title, IconData icon, List<Widget> children) => Padding(
  padding: const EdgeInsets.only(top: 18),
  child: _WorkCard(
    child: Padding(
      padding: const EdgeInsets.all(20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Icon(icon, size: 20),
              const SizedBox(width: 10),
              Text(
                title,
                style: const TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ],
          ),
          const Divider(height: 30),
          ...children,
        ],
      ),
    ),
  ),
);

class ContractorTaskCard extends ConsumerStatefulWidget {
  const ContractorTaskCard({
    super.key,
    required this.task,
    required this.recordId,
  });
  final Map<String, dynamic> task;
  final String recordId;
  @override
  ConsumerState<ContractorTaskCard> createState() => _ContractorTaskCardState();
}

class _ContractorTaskCardState extends ConsumerState<ContractorTaskCard> {
  bool busy = false;
  @override
  Widget build(BuildContext context) {
    final task = widget.task;
    final completed = task['status'] == 'completed';
    final cancelled = task['status'] == 'cancelled';
    final due = DateTime.tryParse(_label(task['endsAt']))?.toLocal();
    final overdue =
        !completed && !cancelled && due != null && due.isBefore(DateTime.now());
    final color = overdue
        ? const Color(0xFFB42318)
        : completed
        ? const Color(0xFF23734C)
        : const Color(0xFF48645A);
    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: _WorkCard(
        child: Padding(
          padding: const EdgeInsets.all(18),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(
                    completed
                        ? Icons.check_circle
                        : Icons.radio_button_unchecked,
                    color: color,
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      _label(task['title']),
                      style: const TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w700,
                        height: 1.4,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  _StatusPill(_status(task['status'])),
                  if (_label(task['phase']).isNotEmpty)
                    _StatusPill(_label(task['phase'])),
                ],
              ),
              const SizedBox(height: 16),
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: color.withValues(alpha: .07),
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      completed
                          ? 'Completed'
                          : cancelled
                          ? 'Cancelled'
                          : overdue
                          ? 'Overdue · Deadline passed'
                          : 'Deadline · your local time',
                      style: TextStyle(
                        color: color,
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      completed
                          ? (task['completedAt'] == null
                                ? 'Task completed'
                                : _time(task['completedAt']))
                          : due == null
                          ? 'Not scheduled'
                          : DateFormat('EEE, MMM d, y · h:mm a').format(due),
                      style: TextStyle(
                        color: color,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 14),
              _field('Starts · your local time', _time(task['startsAt'])),
              if (completed)
                _field('Deadline · your local time', _time(task['endsAt'])),
              _field('Schedule timezone', task['timeZone']),
              _field('Instructions', task['instructions']),
              if (task['workDate'] != null)
                _field('Work date', task['workDate']),
              if (task['createdAt'] != null)
                _field('Created', _time(task['createdAt'])),
              if (!completed && !cancelled)
                OutlinedButton.icon(
                  onPressed: () => Navigator.of(context).push(
                    MaterialPageRoute<void>(
                      builder: (_) => ContractorTimeClock(
                        initialProjectId: widget.recordId,
                        initialTaskId: task['id'].toString(),
                        initialSubject: _label(task['title']),
                      ),
                    ),
                  ),
                  icon: const Icon(Icons.timer_outlined),
                  label: const Text('Track time'),
                ),
              if (!completed && !cancelled)
                FilledButton.icon(
                  onPressed: busy
                      ? null
                      : () async {
                          setState(() => busy = true);
                          try {
                            await ref
                                .read(apiClientProvider)
                                .post(
                                  '/contractor-workspace/${widget.recordId}/tasks/${task['id']}/complete',
                                );
                            ref.invalidate(contractorWorkspaceProvider);
                          } catch (_) {
                            if (context.mounted)
                              ScaffoldMessenger.of(context).showSnackBar(
                                const SnackBar(
                                  content: Text(
                                    'Could not complete task. Refresh and try again.',
                                  ),
                                ),
                              );
                          } finally {
                            if (mounted) setState(() => busy = false);
                          }
                        },
                  icon: Icon(busy ? Icons.hourglass_top : Icons.check),
                  label: Text(busy ? 'Saving…' : 'Mark complete'),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

String _money(dynamic cents, dynamic currency) => cents is num
    ? '${currency ?? 'CAD'} ${(cents / 100).toStringAsFixed(2)}'
    : '';
Widget _section(String title, List<Widget> children) => Padding(
  padding: const EdgeInsets.only(top: 26),
  child: Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Text(
        title,
        style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700),
      ),
      const SizedBox(height: 14),
      ...children,
    ],
  ),
);
Widget _field(String title, dynamic value) => _label(value).isEmpty
    ? const SizedBox.shrink()
    : Padding(
        padding: const EdgeInsets.only(bottom: 12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              title,
              style: const TextStyle(fontSize: 11, color: Color(0xFF7B8277)),
            ),
            const SizedBox(height: 3),
            SelectableText(
              _label(value),
              style: const TextStyle(fontSize: 14, height: 1.55),
            ),
          ],
        ),
      );
Widget _photo(dynamic value) {
  if (value is! String || value.isEmpty) return const SizedBox.shrink();
  try {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(8),
        child: Image.memory(
          base64Decode(value.contains(',') ? value.split(',').last : value),
          errorBuilder: (_, _, _) => const Text('Photo unavailable'),
        ),
      ),
    );
  } catch (_) {
    return const SizedBox.shrink();
  }
}

class _WorkCard extends StatelessWidget {
  const _WorkCard({required this.child});
  final Widget child;
  @override
  Widget build(BuildContext context) => Container(
    clipBehavior: Clip.antiAlias,
    decoration: BoxDecoration(
      color: Colors.white,
      border: Border.all(color: const Color(0xFFE3E6DF)),
      borderRadius: BorderRadius.circular(10),
    ),
    child: child,
  );
}

class _StatusPill extends StatelessWidget {
  const _StatusPill(this.label);
  final String label;
  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
    decoration: BoxDecoration(
      color: const Color(0xFFF1F4EE),
      borderRadius: BorderRadius.circular(5),
    ),
    child: Text(
      label,
      style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600),
    ),
  );
}

class ContractorSchedule extends ConsumerStatefulWidget {
  const ContractorSchedule({super.key, this.recordId});
  final String? recordId;
  @override
  ConsumerState<ContractorSchedule> createState() => _ContractorScheduleState();
}

class _ContractorScheduleState extends ConsumerState<ContractorSchedule> {
  DateTime _week = DateTime.now().subtract(
    Duration(days: DateTime.now().weekday - 1),
  );
  DateTime? _day;
  String _filter = 'all';
  bool sameDay(DateTime a, DateTime b) =>
      a.year == b.year && a.month == b.month && a.day == b.day;
  @override
  Widget build(BuildContext context) => ref
      .watch(contractorWorkspaceProvider)
      .when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (_, _) => Center(
          child: TextButton(
            onPressed: () => ref.invalidate(contractorWorkspaceProvider),
            child: const Text('Retry schedule'),
          ),
        ),
        data: (records) {
          final entries = [
            for (final r in records)
              if (widget.recordId == null || '${r['id']}' == widget.recordId)
                for (final t in _maps(r['tasks'])) {'record': r, 'task': t},
          ];
          entries.sort(
            (a, b) => '${_map(a['task'])['startsAt']}'.compareTo(
              '${_map(b['task'])['startsAt']}',
            ),
          );
          final shown = entries.where((e) {
            final t = _map(e['task']);
            final dayOnly = DateTime.tryParse(_label(t['workDate']));
            final start =
                    DateTime.tryParse(_label(t['startsAt']))?.toLocal() ??
                    DateTime.tryParse(_label(t['endsAt']))?.toLocal() ??
                    dayOnly,
                end =
                    DateTime.tryParse(_label(t['endsAt']))?.toLocal() ??
                    DateTime.tryParse(_label(t['startsAt']))?.toLocal() ??
                    (dayOnly == null
                        ? null
                        : dayOnly
                              .add(const Duration(days: 1))
                              .subtract(const Duration(milliseconds: 1)));
            return (_filter == 'all' || t['status'] == _filter) &&
                (_day == null ||
                    (start != null &&
                        end != null &&
                        !DateTime(
                          _day!.year,
                          _day!.month,
                          _day!.day + 1,
                        ).isBefore(start) &&
                        !DateTime(
                          _day!.year,
                          _day!.month,
                          _day!.day,
                        ).isAfter(end)));
          }).toList();
          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Row(
                children: [
                  Expanded(
                    child: DropdownButtonFormField<String>(
                      initialValue: _filter,
                      decoration: const InputDecoration(
                        labelText: 'Task status',
                        isDense: true,
                        border: OutlineInputBorder(),
                      ),
                      items: [
                        for (final s in [
                          'all',
                          'scheduled',
                          'in_progress',
                          'completed',
                          'cancelled',
                        ])
                          DropdownMenuItem(
                            value: s,
                            child: Text(
                              _status(s),
                              style: const TextStyle(fontSize: 12),
                            ),
                          ),
                      ],
                      onChanged: (s) => setState(() => _filter = s ?? 'all'),
                    ),
                  ),
                  const SizedBox(width: 12),
                  TextButton(
                    onPressed: () => setState(() => _day = null),
                    child: const Text('All dates'),
                  ),
                ],
              ),
              const SizedBox(height: 16),
              Row(
                children: [
                  IconButton(
                    tooltip: 'Previous week',
                    onPressed: () => setState(
                      () => _week = _week.subtract(const Duration(days: 7)),
                    ),
                    icon: const Icon(Icons.chevron_left),
                  ),
                  Expanded(
                    child: Text(
                      '${DateFormat('MMM d').format(_week)} – ${DateFormat('MMM d').format(_week.add(const Duration(days: 6)))}',
                      style: const TextStyle(
                        fontWeight: FontWeight.w700,
                        fontSize: 14,
                      ),
                    ),
                  ),
                  TextButton(
                    onPressed: () => setState(() {
                      _week = DateTime.now().subtract(
                        Duration(days: DateTime.now().weekday - 1),
                      );
                      _day = DateTime.now();
                    }),
                    child: const Text('Today'),
                  ),
                  IconButton(
                    tooltip: 'Next week',
                    onPressed: () => setState(
                      () => _week = _week.add(const Duration(days: 7)),
                    ),
                    icon: const Icon(Icons.chevron_right),
                  ),
                ],
              ),
              Row(
                children: [
                  for (var i = 0; i < 7; i++)
                    Expanded(
                      child: Builder(
                        builder: (context) {
                          final d = _week.add(Duration(days: i));
                          final selected = _day != null && sameDay(_day!, d);
                          final has = entries.any((e) {
                            final start = DateTime.tryParse(
                              _label(_map(e['task'])['startsAt']),
                            )?.toLocal();
                            return start != null && sameDay(start, d);
                          });
                          return InkWell(
                            onTap: () => setState(() => _day = d),
                            borderRadius: BorderRadius.circular(25),
                            child: Container(
                              margin: const EdgeInsets.symmetric(horizontal: 2),
                              padding: const EdgeInsets.symmetric(vertical: 12),
                              decoration: BoxDecoration(
                                color: selected
                                    ? const Color(0xFF282B26)
                                    : const Color(0xFFF6F6F2),
                                borderRadius: BorderRadius.circular(25),
                              ),
                              child: Column(
                                children: [
                                  Text(
                                    DateFormat('E').format(d),
                                    style: TextStyle(
                                      fontSize: 10,
                                      color: selected
                                          ? Colors.white
                                          : Colors.grey,
                                    ),
                                  ),
                                  const SizedBox(height: 6),
                                  Text(
                                    '${d.day}',
                                    style: TextStyle(
                                      fontWeight: FontWeight.w700,
                                      color: selected
                                          ? Colors.white
                                          : const Color(0xFF30332D),
                                    ),
                                  ),
                                  const SizedBox(height: 5),
                                  Text(
                                    has ? '•' : ' ',
                                    style: TextStyle(
                                      color: selected
                                          ? Colors.white
                                          : Colors.grey,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          );
                        },
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 22),
              Text(
                _day == null
                    ? 'All scheduled work'
                    : DateFormat('EEEE, MMM d').format(_day!),
                style: const TextStyle(
                  fontSize: 15,
                  fontWeight: FontWeight.w700,
                ),
              ),
              const SizedBox(height: 14),
              if (shown.isEmpty)
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: 40),
                  child: Center(
                    child: Text('No scheduled tasks for this view.'),
                  ),
                ),
              for (final entry in shown)
                Builder(
                  builder: (context) {
                    final t = _map(entry['task']), r = _map(entry['record']);
                    return Container(
                      margin: const EdgeInsets.only(bottom: 14),
                      decoration: const BoxDecoration(
                        color: Color(0xFFF7F7F4),
                        border: Border(
                          left: BorderSide(color: Color(0xFFE4C75B), width: 4),
                        ),
                      ),
                      child: Material(
                        color: Colors.transparent,
                        child: ListTile(
                          title: Text(
                            _label(t['title']),
                            style: const TextStyle(
                              fontSize: 14,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          subtitle: Text(
                            '${t['phase'] ?? 'General'} · ${r['title']}\n${_time(t['startsAt'])} — ${_time(t['endsAt'])}',
                            style: const TextStyle(fontSize: 11),
                          ),
                          trailing: Text(
                            _status(t['status']),
                            style: const TextStyle(fontSize: 10),
                          ),
                          onTap: widget.recordId != null
                              ? null
                              : () => Navigator.push(
                                  context,
                                  MaterialPageRoute<void>(
                                    builder: (_) => ContractorWorkDetail(
                                      recordId: '${r['id']}',
                                    ),
                                  ),
                                ),
                        ),
                      ),
                    );
                  },
                ),
              const Text(
                'Schedules are managed by admin. Times use your device’s time zone.',
                style: TextStyle(fontSize: 11, color: Colors.grey),
              ),
            ],
          );
        },
      );
}
