import 'dart:async';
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
                                  ? 'Project · ${_maps(record['tasks']).length} tasks'
                                  : 'Assigned lead',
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

class ContractorWorkDetail extends ConsumerWidget {
  const ContractorWorkDetail({super.key, required this.recordId});
  final String recordId;

  @override
  Widget build(BuildContext context, WidgetRef ref) => Scaffold(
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
                  const SizedBox(height: 20),
                  const Text(
                    'Assignments, project stages and schedules are managed by your admin.',
                    style: TextStyle(fontSize: 12, color: Color(0xFF7B8277)),
                  ),
                  _section('Request details', [
                    _field('Service', request['serviceTitle']),
                    _field('Contact name', request['contactName']),
                    _field('Contact phone', request['contactPhone']),
                    _field(
                      'Additional comments',
                      request['additionalComments'],
                    ),
                    _field('Address', property['address']),
                    _field('Property type', property['type']),
                    _field('Purpose', request['purpose']),
                    _field('Start timeframe', request['startTimeframe']),
                    _field('Instructions', request['notes']),
                    _field('Property instructions', property['notes']),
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
                    _photo(request['referencePhoto']),
                    _photo(property['photo']),
                  ]),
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
                  _section('Tasks & schedule', [
                    if (_maps(record['tasks']).isEmpty)
                      const Text('No tasks scheduled by admin yet.'),
                    for (final task in _maps(record['tasks']))
                      Padding(
                        padding: const EdgeInsets.only(bottom: 12),
                        child: _WorkCard(
                          child: Padding(
                            padding: const EdgeInsets.all(14),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  _label(task['title']),
                                  style: const TextStyle(
                                    fontWeight: FontWeight.w700,
                                    fontSize: 15,
                                  ),
                                ),
                                const SizedBox(height: 8),
                                _StatusPill(_status(task['status'])),
                                const SizedBox(height: 12),
                                _field(
                                  'Starts (your local time)',
                                  _time(task['startsAt']),
                                ),
                                _field(
                                  'Ends (your local time)',
                                  _time(task['endsAt']),
                                ),
                                _field(
                                  'Admin scheduling timezone',
                                  task['timeZone'],
                                ),
                                _field('Instructions', task['instructions']),
                              ],
                            ),
                          ),
                        ),
                      ),
                  ]),
                ],
              ),
            );
          },
        ),
  );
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
            Text(_label(value), style: const TextStyle(fontSize: 14)),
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
