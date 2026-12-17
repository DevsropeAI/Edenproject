import 'dart:async';

import 'contractor_time_clock.dart';
import 'contractor_task_dates.dart';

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
          if (section == 'Tasks') {
            return RefreshIndicator(
              onRefresh: () async {
                ref.invalidate(contractorWorkspaceProvider);
                try {
                  await ref.read(contractorWorkspaceProvider.future);
                } catch (_) {}
              },
              child: ListView(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: const EdgeInsets.all(16),
                children: [ContractorTaskBoard(records: records)],
              ),
            );
          }

          final taskView = section == 'Schedule';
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
                  if (_view == 'Overview' && record['kind'] == 'internal') ...[
                    _infoCard('Internal project', Icons.groups_outlined, [
                      _field('Project', record['title']),
                      _field('Description', record['assignmentNote']),
                      _field('Status', record['workflowStatus']),
                    ]),
                  ] else if (_view == 'Overview') ...[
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
                    ContractorTaskBoard(
                      key: ValueKey('task-board-$recordId'),
                      records: [record],
                      projectOnly: true,
                    ),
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
          if (!recordId.startsWith('team-')) ('Estimates', Icons.calculate),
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

const _taskBoardColumns = ['scheduled', 'today', 'in_progress', 'completed'];

Color _taskBoardColor(String bucket) {
  switch (bucket) {
    case 'today':
      return const Color(0xFF2563EB);
    case 'in_progress':
      return const Color(0xFFB7791F);
    case 'overdue':
      return const Color(0xFFB42318);
    case 'completed':
      return const Color(0xFF23734C);
    case 'cancelled':
      return const Color(0xFF777D75);
    default:
      return const Color(0xFF64748B);
  }
}

class ContractorTaskBoard extends ConsumerStatefulWidget {
  const ContractorTaskBoard({
    super.key,
    required this.records,
    this.projectOnly = false,
  });

  final List<Map<String, dynamic>> records;
  final bool projectOnly;

  @override
  ConsumerState<ContractorTaskBoard> createState() =>
      _ContractorTaskBoardState();
}

class _ContractorTaskBoardState extends ConsumerState<ContractorTaskBoard> {
  bool _board = true;
  String _query = '';
  final Set<String> _pending = {};

  String _entryKey(Map<String, dynamic> entry) =>
      '${_map(entry['record'])['id']}:${_map(entry['task'])['id']}';

  String _bucket(Map<String, dynamic> entry) {
    final task = _map(entry['task']);

    if (contractorDueDay(task) != null && contractorTaskOverdue(task)) {
      return 'overdue';
    }

    return contractorTaskBucket(task);
  }

  bool _canMove(Map<String, dynamic> entry, String target) {
    final status = _map(entry['task'])['status'];

    if (_pending.contains(_entryKey(entry))) return false;

    if (target == 'in_progress') {
      return status == 'scheduled';
    }

    if (target == 'completed') {
      return status == 'scheduled' || status == 'in_progress';
    }

    return false;
  }

  Future<void> _move(Map<String, dynamic> entry, String target) async {
    if (!_canMove(entry, target)) return;

    final key = _entryKey(entry);
    final task = _map(entry['task']);
    final record = _map(entry['record']);
    final action = target == 'completed' ? 'complete' : 'start';

    setState(() => _pending.add(key));

    try {
      await ref
          .read(apiClientProvider)
          .post(
            '/contractor-workspace/${record['id']}/tasks/'
            '${Uri.encodeComponent(_label(task['id']))}/$action',
          );

      if (!mounted) return;

      ref.invalidate(contractorWorkspaceProvider);

      try {
        await ref.read(contractorWorkspaceProvider.future);
      } catch (_) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text('Task saved. Pull to refresh the board.'),
            ),
          );
        }
        return;
      }

      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              target == 'completed'
                  ? 'Task completed'
                  : 'Task moved to In progress',
            ),
          ),
        );
      }
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Could not update task. Refresh and try again.'),
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _pending.remove(key));
    }
  }

  void _openDetails(Map<String, dynamic> entry) {
    final recordId = _label(_map(entry['record'])['id']);
    final taskId = _label(_map(entry['task'])['id']);

    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (sheetContext) => SafeArea(
        child: FractionallySizedBox(
          heightFactor: .86,
          child: Consumer(
            builder: (context, sheetRef, _) {
              return sheetRef
                  .watch(contractorWorkspaceProvider)
                  .when(
                    loading: () =>
                        const Center(child: CircularProgressIndicator()),
                    error: (_, _) => Center(
                      child: TextButton(
                        onPressed: () =>
                            sheetRef.invalidate(contractorWorkspaceProvider),
                        child: const Text('Retry'),
                      ),
                    ),
                    data: (records) {
                      final record = records
                          .where((r) => _label(r['id']) == recordId)
                          .firstOrNull;

                      if (record == null) {
                        return const Center(
                          child: Text(
                            'This project is no longer assigned to you.',
                          ),
                        );
                      }

                      final task = _maps(record['tasks'])
                          .where((t) => _label(t['id']) == taskId)
                          .firstOrNull;

                      if (task == null) {
                        return const Center(
                          child: Text('This task is no longer available.'),
                        );
                      }

                      return Column(
                        children: [
                          Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 20),
                            child: Row(
                              children: [
                                Expanded(
                                  child: Text(
                                    _label(record['title']),
                                    style: Theme.of(context)
                                        .textTheme
                                        .titleLarge,
                                  ),
                                ),
                                IconButton(
                                  tooltip: 'Close task details',
                                  onPressed: () =>
                                      Navigator.of(sheetContext).pop(),
                                  icon: const Icon(Icons.close),
                                ),
                              ],
                            ),
                          ),
                          const Divider(),
                          Expanded(
                            child: SingleChildScrollView(
                              padding: const EdgeInsets.all(20),
                              child: ContractorTaskCard(
                                key: ValueKey('$recordId:$taskId'),
                                task: task,
                                recordId: recordId,
                              ),
                            ),
                          ),
                        ],
                      );
                    },
                  );
            },
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final entries = <Map<String, dynamic>>[
      for (final record in widget.records)
        for (final task in _maps(record['tasks']))
          {'record': record, 'task': task},
    ];

    final boardColumns = widget.records.any((r) => r['kind'] == 'internal')
        ? const ['scheduled', 'today', 'in_progress', 'overdue', 'completed']
        : _taskBoardColumns;

    entries.sort((a, b) {
      final left = contractorAssignedDay(_map(a['task']));
      final right = contractorAssignedDay(_map(b['task']));

      if (left == null && right == null) return 0;
      if (left == null) return 1;
      if (right == null) return -1;

      return left.compareTo(right);
    });

    final filtered = entries.where((entry) {
      final task = _map(entry['task']);
      final record = _map(entry['record']);

      return [
        task['title'],
        task['instructions'],
        task['phase'],
        record['title'],
        record['customerName'],
      ].join(' ').toLowerCase().contains(_query.toLowerCase());
    }).toList();

    final cancelled = filtered.where((e) => _bucket(e) == 'cancelled').toList();

    final overdue = entries
        .where((e) => contractorTaskOverdue(_map(e['task'])))
        .length;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          widget.projectOnly ? 'Project tasks' : 'My tasks',
          style: Theme.of(context).textTheme.headlineSmall
              ?.copyWith(fontWeight: FontWeight.w800),
        ),
        const SizedBox(height: 5),
        Text(
          DateFormat('EEEE, MMMM d, yyyy').format(DateTime.now()),
          style: Theme.of(context).textTheme.bodyMedium,
        ),
        const SizedBox(height: 18),
        GridView.count(
          crossAxisCount: 2,
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          mainAxisSpacing: 10,
          crossAxisSpacing: 10,
          mainAxisExtent: 92,
          children: [
            for (final bucket in boardColumns)
              _summary(
                bucket,
                entries.where((e) => _bucket(e) == bucket).length,
              ),
          ],
        ),
        if (overdue > 0)
          Container(
            margin: const EdgeInsets.only(top: 12),
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: const Color(0xFFB42318).withValues(alpha: .07),
              borderRadius: BorderRadius.circular(10),
            ),
            child: Text(
              '$overdue overdue task${overdue == 1 ? '' : 's'} require attention.',
              style: const TextStyle(
                color: Color(0xFFB42318),
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
        const SizedBox(height: 18),
        TextField(
          key: const ValueKey('contractor-task-search'),
          onChanged: (value) => setState(() => _query = value),
          decoration: const InputDecoration(
            prefixIcon: Icon(Icons.search),
            hintText: 'Search tasks or projects',
            border: OutlineInputBorder(),
          ),
        ),
        const SizedBox(height: 12),
        SegmentedButton<bool>(
          segments: const [
            ButtonSegment(
              value: true,
              icon: Icon(Icons.view_kanban_outlined),
              label: Text('Kanban'),
            ),
            ButtonSegment(
              value: false,
              icon: Icon(Icons.view_list_outlined),
              label: Text('List'),
            ),
          ],
          selected: {_board},
          onSelectionChanged: (value) => setState(() => _board = value.first),
          showSelectedIcon: false,
        ),
        const SizedBox(height: 12),
        Text(
          _board
              ? 'Swipe across columns. Hold a task to move it to In progress or Completed.'
              : 'Tasks grouped by assigned date and current progress.',
          style: Theme.of(context).textTheme.bodySmall,
        ),
        const SizedBox(height: 16),
        if (_board)
          LayoutBuilder(
            builder: (context, constraints) {
              final columnWidth = constraints.maxWidth >= 1080
                  ? (constraints.maxWidth - 36) / 4
                  : 278.0;

              return SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    for (final bucket in boardColumns)
                      Padding(
                        padding: EdgeInsets.only(
                          right: bucket == 'completed' ? 0 : 12,
                        ),
                        child: SizedBox(
                          width: columnWidth,
                          child: _column(bucket, filtered),
                        ),
                      ),
                  ],
                ),
              );
            },
          )
        else
          for (final bucket in boardColumns) _listSection(bucket, filtered),
        if (cancelled.isNotEmpty)
          Padding(
            padding: const EdgeInsets.only(top: 16),
            child: ExpansionTile(
              title: Text('Cancelled history (${cancelled.length})'),
              children: [for (final entry in cancelled) _card(entry)],
            ),
          ),
      ],
    );
  }

  Widget _summary(String bucket, int count) {
    final color = _taskBoardColor(bucket);

    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: color.withValues(alpha: .07),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: color.withValues(alpha: .16)),
      ),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            '$count',
            style: TextStyle(
              color: color,
              fontWeight: FontWeight.w800,
              fontSize: 24,
              height: 1,
            ),
          ),
          const SizedBox(height: 6),
          Flexible(
            child: Text(
              contractorTaskBucketLabel(bucket),
              maxLines: 2,
              style: TextStyle(
                color: color,
                fontSize: 12,
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _column(String bucket, List<Map<String, dynamic>> entries) {
    final items = entries.where((e) => _bucket(e) == bucket).toList();
    final color = _taskBoardColor(bucket);

    return DragTarget<Map<String, dynamic>>(
      onWillAcceptWithDetails: (details) => _canMove(details.data, bucket),
      onAcceptWithDetails: (details) {
        _move(details.data, bucket);
      },
      builder: (context, candidates, rejected) => Container(
        constraints: const BoxConstraints(minHeight: 180),
        padding: const EdgeInsets.all(10),
        decoration: BoxDecoration(
          color: color.withValues(alpha: candidates.isNotEmpty ? .16 : .045),
          borderRadius: BorderRadius.circular(14),
          border: Border.all(
            color: color.withValues(alpha: candidates.isNotEmpty ? .9 : .18),
            width: candidates.isNotEmpty ? 2 : 1,
          ),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            _heading(bucket, items.length),
            const SizedBox(height: 12),
            if (items.isEmpty)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 28),
                child: Center(
                  child: Text(
                    'No tasks',
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                ),
              ),
            for (final entry in items) _draggableCard(entry),
          ],
        ),
      ),
    );
  }

  Widget _heading(String bucket, int count) {
    final color = _taskBoardColor(bucket);

    return Row(
      children: [
        Container(
          width: 9,
          height: 9,
          decoration: BoxDecoration(color: color, shape: BoxShape.circle),
        ),
        const SizedBox(width: 8),
        Expanded(
          child: Text(
            contractorTaskBucketLabel(bucket),
            style: TextStyle(fontWeight: FontWeight.w700, color: color),
          ),
        ),
        Text(
          '$count',
          style: TextStyle(color: color, fontWeight: FontWeight.w700),
        ),
      ],
    );
  }

  Widget _listSection(String bucket, List<Map<String, dynamic>> entries) {
    final items = entries.where((e) => _bucket(e) == bucket).toList();

    return Padding(
      padding: const EdgeInsets.only(bottom: 20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _heading(bucket, items.length),
          const SizedBox(height: 12),
          if (items.isEmpty)
            const Padding(
              padding: EdgeInsets.all(12),
              child: Text('No tasks in this category.'),
            ),
          for (final entry in items) _card(entry),
        ],
      ),
    );
  }

  Widget _draggableCard(Map<String, dynamic> entry) {
    if (!_canMove(entry, 'completed')) {
      return _card(entry);
    }

    return LongPressDraggable<Map<String, dynamic>>(
      key: ValueKey('drag-${_entryKey(entry)}'),
      data: entry,
      feedback: Material(
        color: Colors.transparent,
        child: Container(
          width: 240,
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: Theme.of(context).colorScheme.surface,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: _taskBoardColor(_bucket(entry))),
            boxShadow: const [BoxShadow(color: Colors.black26, blurRadius: 12)],
          ),
          child: Text(
            _label(_map(entry['task'])['title']),
            style: const TextStyle(fontWeight: FontWeight.w700),
          ),
        ),
      ),
      childWhenDragging: Opacity(opacity: .35, child: _card(entry)),
      child: _card(entry),
    );
  }

  Widget _card(Map<String, dynamic> entry) {
    final task = _map(entry['task']);
    final record = _map(entry['record']);
    final bucket = _bucket(entry);
    final overdue = contractorTaskOverdue(task);
    final color = overdue ? const Color(0xFFB42318) : _taskBoardColor(bucket);

    final pending = _pending.contains(_entryKey(entry));

    return Padding(
      key: ValueKey('task-${_entryKey(entry)}'),
      padding: const EdgeInsets.only(bottom: 10),
      child: Material(
        color: Theme.of(context).colorScheme.surface,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(12),
          side: BorderSide(color: color.withValues(alpha: .22)),
        ),
        clipBehavior: Clip.antiAlias,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Container(height: 4, color: color),
            InkWell(
              onTap: () => _openDetails(entry),
              child: Padding(
                padding: const EdgeInsets.all(13),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (!widget.projectOnly)
                      Text(
                        _label(record['title']),
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                    const SizedBox(height: 5),
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Expanded(
                          child: Text(
                            _label(task['title']),
                            style: const TextStyle(
                              fontWeight: FontWeight.w800,
                              fontSize: 15,
                            ),
                          ),
                        ),
                        const Icon(Icons.chevron_right, size: 18),
                      ],
                    ),
                    const SizedBox(height: 12),
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: color.withValues(alpha: .08),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            overdue && contractorDueDay(task) == null
                                ? 'OVERDUE · ASSIGNED DATE'
                                : 'ASSIGNED DATE',
                            style: TextStyle(
                              color: color,
                              fontSize: 10,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            contractorAssignedDateLabel(task),
                            style: TextStyle(
                              color: color,
                              fontSize: 15,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                          if (contractorDueDay(task) != null) ...[
                            const SizedBox(height: 10),
                            Text(
                              contractorDeadlineLabel(task),
                              style: TextStyle(
                                color: color,
                                fontWeight: FontWeight.w700,
                                fontSize: 12,
                              ),
                            ),
                            Text(
                              contractorDueDateLabel(task),
                              style: TextStyle(
                                color: color,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                    const SizedBox(height: 10),
                    Wrap(
                      spacing: 6,
                      runSpacing: 6,
                      children: [
                        _StatusPill(contractorTaskBucketLabel(bucket)),
                        if (bucket == 'scheduled')
                          const _StatusPill('Not started'),
                        if (_label(task['phase']).isNotEmpty)
                          _StatusPill(_label(task['phase'])),
                      ],
                    ),
                    if (_label(task['instructions']).isNotEmpty)
                      Padding(
                        padding: const EdgeInsets.only(top: 10),
                        child: Text(
                          _label(task['instructions']),
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: Theme.of(context).textTheme.bodySmall,
                        ),
                      ),
                    if (task['createdAt'] != null)
                      Padding(
                        padding: const EdgeInsets.only(top: 8),
                        child: Text(
                          'Created: ${_time(task['createdAt'])}',
                          style: Theme.of(context).textTheme.bodySmall,
                        ),
                      ),
                  ],
                ),
              ),
            ),
            if (pending)
              const LinearProgressIndicator(minHeight: 2)
            else if (task['status'] == 'scheduled')
              Padding(
                padding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
                child: OutlinedButton.icon(
                  onPressed: () => _move(entry, 'in_progress'),
                  icon: const Icon(Icons.play_arrow, size: 18),
                  label: const Text('Start task'),
                ),
              )
            else if (task['status'] == 'in_progress')
              Padding(
                padding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
                child: FilledButton.icon(
                  onPressed: () => _move(entry, 'completed'),
                  icon: const Icon(Icons.check, size: 18),
                  label: const Text('Mark complete'),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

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
    final dateOnlyDue = contractorDueDay(task);
    final overdue = contractorTaskOverdue(task);
    final assigned = contractorAssignedDay(task);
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
                  _StatusPill(
                    contractorTaskBucketLabel(contractorTaskBucket(task)),
                  ),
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
                          : dateOnlyDue != null
                          ? contractorDeadlineLabel(task)
                          : overdue
                          ? (due != null
                                ? 'Overdue · Deadline passed'
                                : 'Overdue · Assigned date passed')
                          : due != null
                          ? 'Deadline · your local time'
                          : 'Assigned date',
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
                          : dateOnlyDue != null
                          ? contractorDueDateLabel(task)
                          : due == null
                          ? contractorAssignedDateLabel(task)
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
              if (assigned != null)
                _field('Assigned date', contractorAssignedDateLabel(task)),
              if (dateOnlyDue != null)
                _field('Due date', contractorDueDateLabel(task)),
              if (task['startsAt'] != null)
                _field('Legacy start time', _time(task['startsAt'])),
              if (completed && task['endsAt'] != null)
                _field('Legacy deadline', _time(task['endsAt'])),
              if (task['startsAt'] != null || task['endsAt'] != null)
                _field('Schedule timezone', task['timeZone']),
              _field('Instructions', task['instructions']),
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
              if (task['status'] == 'scheduled')
                OutlinedButton.icon(
                  onPressed: busy
                      ? null
                      : () async {
                          setState(() => busy = true);

                          try {
                            await ref
                                .read(apiClientProvider)
                                .post(
                                  '/contractor-workspace/${widget.recordId}/tasks/'
                                  '${Uri.encodeComponent(_label(task['id']))}/start',
                                );

                            if (mounted) {
                              ref.invalidate(contractorWorkspaceProvider);
                            }
                          } catch (_) {
                            if (context.mounted) {
                              ScaffoldMessenger.of(context).showSnackBar(
                                const SnackBar(
                                  content: Text(
                                    'Could not start task. Refresh and try again.',
                                  ),
                                ),
                              );
                            }
                          } finally {
                            if (mounted) setState(() => busy = false);
                          }
                        },
                  icon: const Icon(Icons.play_arrow),
                  label: const Text('Start task'),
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
            return (_filter == 'all' || t['status'] == _filter) &&
                (_day == null || contractorTaskOccursOn(t, _day!));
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
                            return contractorTaskOccursOn(_map(e['task']), d);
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
                            '${t['phase'] ?? 'General'} · ${r['title']}\nAssigned: ${contractorAssignedDateLabel(t)}${t['startsAt'] != null || t['endsAt'] != null ? '\n${_time(t['startsAt'])} — ${_time(t['endsAt'])}' : ''}',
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
                'Assigned dates are managed by admin. Legacy times use your device’s time zone.',
                style: TextStyle(fontSize: 11, color: Colors.grey),
              ),
            ],
          );
        },
      );
}
