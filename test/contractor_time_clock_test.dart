import 'package:dio/dio.dart';
import 'package:eden_frontend/core/network/api_client.dart';
import 'package:eden_frontend/core/storage/secure_storage.dart';
import 'package:eden_frontend/features/auth/providers/auth_provider.dart';
import 'package:eden_frontend/features/home/presentation/screens/contractor_time_clock.dart';
import 'package:eden_frontend/features/home/presentation/screens/contractor_workspace.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

class ClockApi extends ApiClient {
  ClockApi() : super(SecureStorage());
  final actions = <String>[];
  int gets = 0;
  Map<String, dynamic>? entry;
  @override
  Future<Response> get(
    String path, {
    Map<String, dynamic>? queryParameters,
  }) async {
    gets++;
    return Response(
      requestOptions: RequestOptions(path: path),
      data: {
        'serverNow': DateTime.now().millisecondsSinceEpoch,
        'entries': [if (entry != null) entry],
      },
    );
  }

  @override
  Future<Response> post(String path, {dynamic data}) async {
    final action = data['action'] as String;
    actions.add(action);
    if (action == 'start') {
      expect(data['projectId'], '1');
      expect(data['taskId'], 'task1');
      expect(data['subject'], 'Install cabinets');
      entry = {
        'id': 'clock1',
        'projectId': '1',
        'projectTitle': 'Kitchen',
        'taskTitle': 'Install cabinets',
        'subject': data['subject'],
        'workDate': data['workDate'],
        'status': 'running',
        'elapsedMs': 60000,
        'startedAt': DateTime.now().millisecondsSinceEpoch,
        'createdAt': DateTime.now().millisecondsSinceEpoch,
      };
    } else
      entry = {
        ...entry!,
        'status': action == 'pause'
            ? 'paused'
            : action == 'resume'
            ? 'running'
            : 'submitted',
      };
    return Response(
      requestOptions: RequestOptions(path: path),
      data: {'saved': true},
    );
  }
}

void main() {
  testWidgets(
    'contractor clocks in, pauses, resumes and submits; local ticks do not poll each second',
    (tester) async {
      tester.view.physicalSize = const Size(427, 952);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final api = ClockApi();
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            apiClientProvider.overrideWithValue(api),
            activeAccountIdProvider.overrideWithValue('worker'),
            contractorWorkspaceProvider.overrideWith(
              (_) async => [
                {
                  'id': '1',
                  'title': 'Kitchen',
                  'stage': 'project',
                  'tasks': [
                    {
                      'id': 'task1',
                      'title': 'Install cabinets',
                      'status': 'scheduled',
                    },
                  ],
                },
              ],
            ),
          ],
          child: const MaterialApp(
            home: ContractorTimeClock(
              initialProjectId: '1',
              initialTaskId: 'task1',
              initialSubject: 'Install cabinets',
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.text('Clock in'));
      await tester.tap(find.text('Clock in'));
      await tester.pumpAndSettle();
      expect(find.text('Clocked in'), findsOneWidget);
      final getCount = api.gets;
      await tester.pump(const Duration(seconds: 3));
      expect(api.gets, getCount);
      await tester.ensureVisible(find.text('Pause'));
      await tester.tap(find.text('Pause'));
      await tester.pumpAndSettle();
      expect(find.text('Paused'), findsOneWidget);
      await tester.tap(find.text('Resume'));
      await tester.pumpAndSettle();
      expect(find.text('Clocked in'), findsOneWidget);
      await tester.tap(find.text('Clock out & submit'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Clock out'));
      await tester.pumpAndSettle();
      expect(api.actions, ['start', 'pause', 'resume', 'stop']);
      expect(api.entry!['status'], 'submitted');
      expect(find.text('Clock in'), findsOneWidget);
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox.shrink());
    },
  );
}
