import 'package:eden_frontend/core/network/api_client.dart';
import 'package:eden_frontend/core/storage/secure_storage.dart';
import 'package:eden_frontend/features/home/presentation/screens/contractor_workspace.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:dio/dio.dart';

class CompletionApi extends ApiClient {
  CompletionApi() : super(SecureStorage());
  String? completedPath;
  @override
  Future<Response> post(String path, {dynamic data}) async {
    completedPath = path;
    return Response(
      requestOptions: RequestOptions(path: path),
      data: {'status': 'completed'},
    );
  }
}

void main() {
  testWidgets('task shows overdue deadline and completes through scoped API', (
    tester,
  ) async {
    final api = CompletionApi();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [apiClientProvider.overrideWithValue(api)],
        child: MaterialApp(
          home: Scaffold(
            body: SingleChildScrollView(
              child: ContractorTaskCard(
                recordId: '5',
                task: {
                  'id': 'task1',
                  'title': 'Install cabinets',
                  'status': 'scheduled',
                  'startsAt': '2020-01-01T10:00:00Z',
                  'endsAt': '2020-01-01T12:00:00Z',
                  'instructions': 'Use approved plan',
                },
              ),
            ),
          ),
        ),
      ),
    );
    expect(find.text('Overdue · Deadline passed'), findsOneWidget);
    await tester.ensureVisible(find.text('Mark complete'));
    await tester.tap(find.text('Mark complete'));
    await tester.pumpAndSettle();
    expect(api.completedPath, '/contractor-workspace/5/tasks/task1/complete');
    expect(tester.takeException(), isNull);
  });
}
