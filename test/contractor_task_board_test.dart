import 'package:dio/dio.dart';
import 'package:eden_frontend/core/network/api_client.dart';
import 'package:eden_frontend/core/storage/secure_storage.dart';
import 'package:eden_frontend/features/home/presentation/screens/contractor_workspace.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/intl.dart';

String dayOffset(int offset) {
  final now = DateTime.now();

  return DateFormat('yyyy-MM-dd')
      .format(DateTime(now.year, now.month, now.day + offset));
}

Map<String, dynamic> taskFixture(
  String id,
  String title,
  String status,
  int offset,
) {
  return {
    'id': id,
    'title': title,
    'status': status,
    'workDate': dayOffset(offset),
    'createdAt': DateTime.now().toUtc().toIso8601String(),
    'phase': 'Installation',
    'instructions': 'Use approved materials.',
  };
}

class BoardApi extends ApiClient {
  BoardApi(this.tasks) : super(SecureStorage());

  final List<Map<String, dynamic>> tasks;
  final List<String> requests = [];

  List<Map<String, dynamic>> get records => [
    {
      'id': '25',
      'title': 'Garage Renovation',
      'stage': 'project',
      'customerName': 'Test Customer',
      'tasks': tasks.map((task) => {...task}).toList(),
    },
  ];

  @override
  Future<Response> post(String path, {dynamic data}) async {
    requests.add(path);

    final parts = path.split('/');
    final id = parts[parts.length - 2];
    final action = parts.last;

    final task = tasks.firstWhere((task) => task['id'] == id);

    if (action == 'start') {
      task['status'] = 'in_progress';
    } else if (action == 'complete') {
      task['status'] = 'completed';
      task['completedAt'] = DateTime.now().toUtc().toIso8601String();
    } else {
      throw StateError('Unexpected task action: $action');
    }

    return Response(
      requestOptions: RequestOptions(path: path),
      data: {'status': task['status']},
    );
  }
}

Widget boardHost(BoardApi api) {
  return ProviderScope(
    overrides: [
      apiClientProvider.overrideWithValue(api),
      contractorWorkspaceProvider.overrideWith((ref) async => api.records),
    ],
    child: MaterialApp(
      home: Scaffold(
        body: Consumer(
          builder: (context, ref, _) {
            return ref
                .watch(contractorWorkspaceProvider)
                .when(
                  loading: () =>
                      const Center(child: CircularProgressIndicator()),
                  error: (error, stack) => Text('$error'),
                  data: (records) => ListView(
                    padding: const EdgeInsets.all(16),
                    children: [ContractorTaskBoard(records: records)],
                  ),
                );
          },
        ),
      ),
    ),
  );
}

void main() {
  testWidgets(
    'board displays scheduled, today, in progress and completed tasks',
    (tester) async {
      await tester.binding.setSurfaceSize(const Size(1200, 1500));

      addTearDown(() => tester.binding.setSurfaceSize(null));

      final api = BoardApi([
        taskFixture('future', 'Future installation', 'scheduled', 2),
        taskFixture('today', 'Inspect flooring', 'scheduled', 0),
        taskFixture('progress', 'Install cabinets', 'in_progress', 0),
        taskFixture('done', 'Site measurements', 'completed', -1),
        taskFixture('late', 'Overdue inspection', 'scheduled', -2),
        taskFixture('cancelled', 'Cancelled painting', 'cancelled', 0),
      ]);

      await tester.pumpWidget(boardHost(api));
      await tester.pumpAndSettle();

      expect(find.text('Scheduled'), findsWidgets);
      expect(find.text("Today's tasks"), findsWidgets);
      expect(find.text('In progress'), findsWidgets);
      expect(find.text('Completed'), findsWidgets);

      expect(find.text('Future installation'), findsOneWidget);
      expect(find.text('Inspect flooring'), findsOneWidget);
      expect(find.text('Install cabinets'), findsOneWidget);
      expect(find.text('Site measurements'), findsOneWidget);
      expect(find.text('Overdue inspection'), findsOneWidget);
      expect(find.text('OVERDUE · ASSIGNED DATE'), findsOneWidget);

      expect(find.text('Cancelled history (1)'), findsOneWidget);

      expect(tester.takeException(), isNull);

      await tester.ensureVisible(find.text('List'));
      await tester.tap(find.text('List'));
      await tester.pumpAndSettle();

      expect(find.text('Future installation'), findsOneWidget);
      expect(find.text('Inspect flooring'), findsOneWidget);
      expect(find.text('Site measurements'), findsOneWidget);

      expect(api.requests, isEmpty);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets(
    'contractor starts and completes a task through the existing provider',
    (tester) async {
      await tester.binding.setSurfaceSize(const Size(420, 900));

      addTearDown(() => tester.binding.setSurfaceSize(null));

      final api = BoardApi([
        taskFixture('work1', 'Install garage lighting', 'scheduled', 0),
      ]);

      await tester.pumpWidget(boardHost(api));
      await tester.pumpAndSettle();

      await tester.ensureVisible(find.text('List'));
      await tester.tap(find.text('List'));
      await tester.pumpAndSettle();

      final start = find.text('Start task');

      expect(start, findsOneWidget);

      await tester.ensureVisible(start);
      await tester.tap(start);
      await tester.pumpAndSettle();

      expect(api.requests, ['/contractor-workspace/25/tasks/work1/start']);

      expect(api.tasks.single['status'], 'in_progress');

      final complete = find.text('Mark complete');

      expect(complete, findsOneWidget);

      await tester.ensureVisible(complete);
      await tester.tap(complete);
      await tester.pumpAndSettle();

      expect(api.requests, [
        '/contractor-workspace/25/tasks/work1/start',
        '/contractor-workspace/25/tasks/work1/complete',
      ]);

      expect(api.tasks.single['status'], 'completed');
      expect(api.tasks.single['workDate'], dayOffset(0));

      expect(find.text('Start task'), findsNothing);
      expect(find.text('Mark complete'), findsNothing);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('board card can be dragged into In progress', (tester) async {
    await tester.binding.setSurfaceSize(const Size(1200, 1500));

    addTearDown(() => tester.binding.setSurfaceSize(null));

    final api = BoardApi([
      taskFixture('drag1', 'Move this task', 'scheduled', 0),
    ]);

    await tester.pumpWidget(boardHost(api));
    await tester.pumpAndSettle();

    final source = find.text('Move this task');

    await tester.ensureVisible(source);
    await tester.pumpAndSettle();

    final targets = find.byWidgetPredicate(
      (widget) => widget is DragTarget<Map<String, dynamic>>,
    );

    expect(targets, findsNWidgets(4));

    final destination = targets.at(2);

    final gesture = await tester.startGesture(tester.getCenter(source));

    await tester.pump(const Duration(milliseconds: 700));

    await gesture.moveTo(tester.getCenter(destination));

    await tester.pump(const Duration(milliseconds: 150));

    await gesture.up();
    await tester.pumpAndSettle();

    expect(api.requests, ['/contractor-workspace/25/tasks/drag1/start']);

    expect(api.tasks.single['status'], 'in_progress');

    expect(tester.takeException(), isNull);
  });
}
