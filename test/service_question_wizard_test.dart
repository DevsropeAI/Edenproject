import 'package:dio/dio.dart';
import 'package:eden_frontend/core/network/api_client.dart';
import 'package:eden_frontend/core/storage/secure_storage.dart';
import 'package:eden_frontend/features/home/presentation/screens/service_question_wizard.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

class QuestionApi extends ApiClient {
  QuestionApi() : super(SecureStorage());
  bool fail = false;
  @override
  Future<Response> get(
    String path, {
    Map<String, dynamic>? queryParameters,
  }) async {
    if (fail) throw Exception('Offline');
    return Response(
      requestOptions: RequestOptions(path: path),
      data: {
        'version': 2,
        'questions': [
          {
            'id': 'scope',
            'label': 'Describe the work',
            'type': 'text',
            'required': true,
            'options': [],
          },
          {
            'id': 'priority',
            'label': 'Choose one priority',
            'type': 'radio',
            'required': true,
            'options': ['Quality', 'Cost'],
          },
          {
            'id': 'rooms',
            'label': 'Choose the rooms',
            'type': 'checkbox',
            'required': true,
            'options': ['Kitchen', 'Bathroom'],
          },
        ],
      },
    );
  }
}

void main() {
  for (final width in [360.0, 1280.0]) {
    testWidgets(
      'one question at a time, validation, previous and snapshot at $width',
      (tester) async {
        await tester.binding.setSurfaceSize(Size(width, 850));
        addTearDown(() => tester.binding.setSurfaceSize(null));
        Map<String, dynamic>? result;
        await tester.pumpWidget(
          ProviderScope(
            overrides: [apiClientProvider.overrideWithValue(QuestionApi())],
            child: MaterialApp(
              home: Builder(
                builder: (context) => Scaffold(
                  body: TextButton(
                    onPressed: () async {
                      result = await Navigator.push<Map<String, dynamic>>(
                        context,
                        MaterialPageRoute(
                          builder: (_) => const ServiceQuestionWizard(
                            serviceId: 'sample',
                            serviceName: 'Sample service',
                            initial: {
                              'contactName': 'Example Customer',
                              'contactPhone': '+1 202-555-0123',
                              'estimatedBudgetCents': 25000,
                            },
                          ),
                        ),
                      );
                    },
                    child: const Text('Start'),
                  ),
                ),
              ),
            ),
          ),
        );
        await tester.tap(find.text('Start'));
        await tester.pumpAndSettle();
        expect(find.text('Describe the work'), findsOneWidget);
        expect(find.text('Choose one priority'), findsNothing);
        await tester.tap(find.text('Next'));
        await tester.pumpAndSettle();
        expect(find.text('Please answer this question.'), findsOneWidget);
        await tester.enterText(
          find.byType(TextFormField),
          'Invented test project',
        );
        await tester.tap(find.text('Next'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Quality'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Previous'));
        await tester.pumpAndSettle();
        expect(find.text('Invented test project'), findsOneWidget);
        await tester.tap(find.text('Next'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Next'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Kitchen'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Bathroom'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Next'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Next'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Next'));
        await tester.pumpAndSettle();
        expect(
          find.text('What is your estimated budget in CAD?'),
          findsOneWidget,
        );
        await tester.enterText(find.byType(TextFormField), '500');
        await tester.pump();
        expect(result, isNull);
        await tester.tap(find.text('Review request'));
        await tester.pumpAndSettle();
        expect(find.text('Review your request'), findsOneWidget);
        expect(result, isNull);
        await tester.tap(find.text('Submit request'));
        await tester.pumpAndSettle();
        expect(result?['estimatedBudgetCents'], 50000);
        expect(result?['questionnaireVersion'], 2);
        expect(result?['serviceAnswers'], {
          'scope': 'Invented test project',
          'priority': 'Quality',
          'rooms': ['Kitchen', 'Bathroom'],
        });
        expect(tester.takeException(), isNull);
      },
    );
  }
  testWidgets('failed question loading offers a retry, not submission', (
    tester,
  ) async {
    final api = QuestionApi()..fail = true;
    await tester.pumpWidget(
      ProviderScope(
        overrides: [apiClientProvider.overrideWithValue(api)],
        child: const MaterialApp(
          home: ServiceQuestionWizard(
            serviceId: 'sample',
            serviceName: 'Sample service',
            initial: {},
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Retry questions'), findsOneWidget);
    expect(find.text('Submit request'), findsNothing);
    api.fail = false;
    await tester.tap(find.text('Retry questions'));
    await tester.pumpAndSettle();
    expect(find.text('Describe the work'), findsOneWidget);
  });
}
