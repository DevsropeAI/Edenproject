import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../../../../core/network/api_client.dart';
import '../../../auth/providers/auth_provider.dart';
import '../../../auth/data/repositories/auth_repository.dart';
import 'contractor_workspace.dart';

final contractorClockProvider =
    FutureProvider.autoDispose<Map<String, dynamic>>((ref) async {
      final id = ref.watch(activeAccountIdProvider);
      if (id == null) return {'entries': <Map<String, dynamic>>[]};
      final timer = Timer(const Duration(seconds: 20), ref.invalidateSelf);
      ref.onDispose(timer.cancel);
      final result = await ref
          .watch(apiClientProvider)
          .get('/contractor-time-clock');
      return {
        ...Map<String, dynamic>.from(result.data as Map),
        'receivedAt': DateTime.now().millisecondsSinceEpoch,
      };
    });
String clockDuration(num milliseconds) {
  final s = (milliseconds / 1000).floor();
  return [
    s ~/ 3600,
    (s ~/ 60) % 60,
    s % 60,
  ].map((n) => '$n'.padLeft(2, '0')).join(':');
}

String _clockDate(dynamic ms) => ms is num
    ? DateFormat('MMM d, y · h:mm a')
          .format(DateTime.fromMillisecondsSinceEpoch(ms.toInt()).toLocal())
    : '—';

class ContractorTimeClock extends ConsumerStatefulWidget {
  const ContractorTimeClock({
    super.key,
    this.embedded = false,
    this.initialProjectId,
    this.initialTaskId,
    this.initialSubject,
  });
  final bool embedded;
  final String? initialProjectId, initialTaskId, initialSubject;
  @override
  ConsumerState<ContractorTimeClock> createState() =>
      _ContractorTimeClockState();
}

class _ContractorTimeClockState extends ConsumerState<ContractorTimeClock>
    with WidgetsBindingObserver {
  late final TextEditingController subject;
  late final Timer tick;
  String? projectId, taskId;
  late DateTime workDate;
  bool busy = false;
  String? error;
  @override
  void initState() {
    super.initState();
    subject = TextEditingController(text: widget.initialSubject ?? '');
    projectId = widget.initialProjectId;
    taskId = widget.initialTaskId;
    workDate = DateTime.now();
    WidgetsBinding.instance.addObserver(this);
    tick = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted) setState(() {});
    });
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed)
      ref.invalidate(contractorClockProvider);
  }

  @override
  void dispose() {
    tick.cancel();
    subject.dispose();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  Future<void> action(String action, {String? id}) async {
    if (busy) return;
    if (action == 'start' &&
        (projectId == null || subject.text.trim().isEmpty)) {
      setState(() => error = 'Choose a project and enter a subject.');
      return;
    }
    setState(() {
      busy = true;
      error = null;
    });
    try {
      await ref
          .read(apiClientProvider)
          .post(
            '/contractor-time-clock',
            data: {
              'action': action,
              if (id != null) 'id': id,
              if (action == 'start') ...{
                'projectId': projectId,
                'taskId': taskId,
                'subject': subject.text.trim(),
                'workDate': DateFormat('yyyy-MM-dd').format(workDate),
                // Clock instants use UTC; workDate is the separately selected local work day.
                'timeZone': 'UTC',
              },
            },
          );
    } catch (e) {
      if (mounted) setState(() => error = apiError(e));
    } finally {
      ref.invalidate(contractorClockProvider);
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final clock = ref.watch(contractorClockProvider);
    final workspace = ref.watch(contractorWorkspaceProvider);
    final body = clock.when(
      loading: () => const Center(child: CircularProgressIndicator()),
      error: (_, _) => Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Text(
                'Time tracking is unavailable. Please try again or contact your admin.',
              ),
              TextButton(
                onPressed: () => ref.invalidate(contractorClockProvider),
                child: const Text('Retry'),
              ),
            ],
          ),
        ),
      ),
      data: (data) {
        final entries = (data['entries'] as List? ?? [])
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
        final open = entries
            .where((e) => ['running', 'paused'].contains(e['status']))
            .firstOrNull;
        final projects = (workspace.value ?? [])
            .where((p) => p['stage'] == 'project')
            .toList();
        final project = projects
            .where((p) => p['id'].toString() == projectId)
            .firstOrNull;
        final tasks = (project?['tasks'] as List? ?? [])
            .whereType<Map>()
            .where((t) => !['completed', 'cancelled'].contains(t['status']))
            .toList();
        num elapsed(Map e) =>
            (e['elapsedMs'] as num? ?? 0) +
            (e['status'] == 'running'
                ? (DateTime.now().millisecondsSinceEpoch -
                          (data['receivedAt'] as num? ??
                              DateTime.now().millisecondsSinceEpoch))
                      .clamp(0, 9007199254740991)
                : 0);
        return RefreshIndicator(
          onRefresh: () async {
            ref.invalidate(contractorClockProvider);
            await ref.read(contractorClockProvider.future);
          },
          child: ListView(
            padding: const EdgeInsets.all(20),
            physics: const AlwaysScrollableScrollPhysics(),
            children: [
              const Text(
                'Track your work',
                style: TextStyle(fontSize: 22, fontWeight: FontWeight.w700),
              ),
              const SizedBox(height: 8),
              const Text(
                'Clock time against an assigned project. Your admin can review submitted hours.',
                style: TextStyle(
                  color: Color(0xFF71806D),
                  height: 1.5,
                  fontSize: 13,
                ),
              ),
              const SizedBox(height: 20),
              if (open != null)
                _card([
                  Row(
                    children: [
                      Icon(
                        open['status'] == 'running'
                            ? Icons.play_circle
                            : Icons.pause_circle,
                        color: const Color(0xFF4D7951),
                      ),
                      const SizedBox(width: 8),
                      Text(
                        open['status'] == 'running' ? 'Clocked in' : 'Paused',
                        style: const TextStyle(fontWeight: FontWeight.w700),
                      ),
                    ],
                  ),
                  const SizedBox(height: 18),
                  Text(
                    clockDuration(elapsed(open)),
                    style: const TextStyle(
                      fontSize: 42,
                      fontWeight: FontWeight.w700,
                      fontFeatures: [FontFeature.tabularFigures()],
                    ),
                  ),
                  const SizedBox(height: 12),
                  Text(
                    open['subject'].toString(),
                    style: const TextStyle(
                      fontSize: 17,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    '${open['projectTitle']} · ${open['taskTitle'] ?? 'Project-level work'}',
                    style: const TextStyle(color: Color(0xFF71806D)),
                  ),
                  const SizedBox(height: 12),
                  Text('Work date: ${open['workDate']}'),
                  Text(
                    'Clocked in: ${_clockDate(open['startedAt'])}',
                    style: const TextStyle(fontSize: 12),
                  ),
                  const SizedBox(height: 20),
                  Wrap(
                    spacing: 12,
                    runSpacing: 12,
                    children: [
                      OutlinedButton.icon(
                        onPressed: busy
                            ? null
                            : () => action(
                                open['status'] == 'running'
                                    ? 'pause'
                                    : 'resume',
                                id: open['id'],
                              ),
                        icon: Icon(
                          open['status'] == 'running'
                              ? Icons.pause
                              : Icons.play_arrow,
                        ),
                        label: Text(
                          open['status'] == 'running' ? 'Pause' : 'Resume',
                        ),
                      ),
                      FilledButton.icon(
                        onPressed: busy
                            ? null
                            : () async {
                                final confirmed = await showDialog<bool>(
                                  context: context,
                                  builder: (c) => AlertDialog(
                                    title: const Text('Clock out?'),
                                    content: const Text(
                                      'Your recorded time will be submitted to admin. This does not complete the task.',
                                    ),
                                    actions: [
                                      TextButton(
                                        onPressed: () =>
                                            Navigator.pop(c, false),
                                        child: const Text('Cancel'),
                                      ),
                                      FilledButton(
                                        onPressed: () => Navigator.pop(c, true),
                                        child: const Text('Clock out'),
                                      ),
                                    ],
                                  ),
                                );
                                if (confirmed == true)
                                  await action('stop', id: open['id']);
                              },
                        icon: const Icon(Icons.stop),
                        label: const Text('Clock out & submit'),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  const Text(
                    'Your timer is saved on the server. You can safely close the app.',
                    style: TextStyle(fontSize: 12, color: Color(0xFF71806D)),
                  ),
                ])
              else
                _card([
                  if (workspace.isLoading) const LinearProgressIndicator(),
                  if (workspace.hasError)
                    TextButton(
                      onPressed: () =>
                          ref.invalidate(contractorWorkspaceProvider),
                      child: const Text('Retry assigned projects'),
                    ),
                  DropdownButtonFormField<String>(
                    initialValue: project?['id'].toString(),
                    isExpanded: true,
                    decoration: const InputDecoration(
                      labelText: 'Assigned project',
                    ),
                    items: projects
                        .map(
                          (p) => DropdownMenuItem(
                            value: p['id'].toString(),
                            child: Text(
                              p['title'].toString(),
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                        )
                        .toList(),
                    onChanged: busy
                        ? null
                        : (value) => setState(() {
                            projectId = value;
                            taskId = null;
                          }),
                  ),
                  const SizedBox(height: 16),
                  DropdownButtonFormField<String>(
                    key: ValueKey('$projectId:$taskId'),
                    initialValue: tasks.any((t) => t['id'] == taskId)
                        ? taskId
                        : '',
                    isExpanded: true,
                    decoration: const InputDecoration(
                      labelText: 'Task (optional)',
                    ),
                    items: [
                      const DropdownMenuItem(
                        value: '',
                        child: Text('Project-level work'),
                      ),
                      ...tasks.map(
                        (t) => DropdownMenuItem(
                          value: t['id'].toString(),
                          child: Text(
                            t['title'].toString(),
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                      ),
                    ],
                    onChanged: busy
                        ? null
                        : (value) => setState(() {
                            taskId = value == '' ? null : value;
                            if (subject.text.isEmpty && taskId != null)
                              subject.text = tasks
                                  .firstWhere((t) => t['id'] == taskId)['title']
                                  .toString();
                          }),
                  ),
                  const SizedBox(height: 16),
                  TextField(
                    controller: subject,
                    enabled: !busy,
                    maxLength: 150,
                    decoration: const InputDecoration(
                      labelText: 'Subject',
                      hintText: 'What are you working on?',
                    ),
                  ),
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.calendar_today_outlined),
                    title: const Text('Work date'),
                    subtitle: Text(
                      DateFormat('EEE, MMM d, y').format(workDate),
                    ),
                    trailing: const Icon(Icons.edit_calendar),
                    onTap: busy
                        ? null
                        : () async {
                            final selected = await showDatePicker(
                              context: context,
                              initialDate: workDate,
                              firstDate: DateTime(2020),
                              lastDate: DateTime.now().add(
                                const Duration(days: 365),
                              ),
                            );
                            if (selected != null)
                              setState(() => workDate = selected);
                          },
                  ),
                  const SizedBox(height: 12),
                  FilledButton.icon(
                    onPressed: busy || project == null
                        ? null
                        : () => action('start'),
                    icon: const Icon(Icons.play_arrow),
                    label: Text(busy ? 'Saving…' : 'Clock in'),
                  ),
                  if (!workspace.isLoading && projects.isEmpty)
                    const Padding(
                      padding: EdgeInsets.only(top: 12),
                      child: Text(
                        'Your admin must assign a project before you can clock in.',
                      ),
                    ),
                ]),
              if (error != null)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 12),
                  child: Text(
                    error!,
                    style: const TextStyle(color: Color(0xFFB42318)),
                  ),
                ),
              const SizedBox(height: 28),
              const Text(
                'Time history',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
              ),
              const SizedBox(height: 14),
              if (entries
                  .where((e) => !['running', 'paused'].contains(e['status']))
                  .isEmpty)
                const Text('Submitted hours will appear here.'),
              for (final e in entries.where(
                (e) => !['running', 'paused'].contains(e['status']),
              ))
                _card([
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          e['subject'].toString(),
                          style: const TextStyle(fontWeight: FontWeight.w700),
                        ),
                      ),
                      Text(
                        clockDuration(elapsed(e)),
                        style: const TextStyle(fontWeight: FontWeight.w700),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Text(e['projectTitle'].toString()),
                  Text(
                    '${e['workDate']} · ${e['status'] == 'approved' ? 'Approved' : 'Awaiting admin approval'}',
                    style: const TextStyle(
                      fontSize: 12,
                      color: Color(0xFF71806D),
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    '${_clockDate(e['startedAt'])} → ${_clockDate(e['stoppedAt'])}',
                    style: const TextStyle(fontSize: 11),
                  ),
                  Text(
                    'Created: ${_clockDate(e['createdAt'])}',
                    style: const TextStyle(
                      fontSize: 11,
                      color: Color(0xFF71806D),
                    ),
                  ),
                ]),
              if (data['hasMore'] == true)
                const Text(
                  'Showing the latest 1,000 entries. Contact admin for older records.',
                ),
            ],
          ),
        );
      },
    );
    return widget.embedded
        ? body
        : Scaffold(
            backgroundColor: Colors.white,
            appBar: AppBar(title: const Text('Time Clock')),
            body: body,
          );
  }

  Widget _card(List<Widget> children) => Padding(
    padding: const EdgeInsets.only(bottom: 16),
    child: Material(
      color: Colors.white,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: const BorderSide(color: Color(0xFFE2E7DE)),
      ),
      child: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: children,
        ),
      ),
    ),
  );
}
