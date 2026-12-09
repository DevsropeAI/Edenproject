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
  testWidgets('remembered address and pin can be reused across services or replaced',(tester)async{
    final api=RememberedLocationApi();
    Widget app(String service)=>ProviderScope(key:ValueKey(service),overrides:[apiClientProvider.overrideWithValue(api)],child:MaterialApp(home:ServiceQuestionWizard(serviceId:service,serviceName:service,directRequest:true,initial:const {'contactName':'Example Customer','contactPhone':'+1 202-555-0123','estimatedBudgetCents':20000})));
    await tester.pumpWidget(app('first'));await tester.pumpAndSettle();
    expect(find.text('Your previous location'),findsOneWidget);
    expect(find.text('Change map pin'),findsOneWidget);
    await tester.tap(find.text('Next'));await tester.pumpAndSettle();
    expect(api.paths,['/request-location']);
    await tester.pumpWidget(app('second'));await tester.pumpAndSettle();
    expect(find.text('Your previous location'),findsOneWidget);
    await tester.tap(find.text('Enter a new location'));await tester.pumpAndSettle();
    expect(find.text('Choose location on map'),findsOneWidget);
    await tester.enterText(find.byType(TextFormField),'Invented new address');
    await tester.tap(find.text('Next'));await tester.pumpAndSettle();
    expect(find.text('Enter the project address and select its map pin.'),findsOneWidget);
    await tester.tap(find.text('Use this location'));await tester.pumpAndSettle();
    expect(find.text('Change map pin'),findsOneWidget);
    await tester.tap(find.text('Next'));await tester.pumpAndSettle();
    expect(api.paths,['/request-location','/request-location']);
    expect(tester.takeException(),isNull);
  });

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
class RememberedLocationApi extends ApiClient {
  RememberedLocationApi():super(SecureStorage());
  Map<String,dynamic> location={'address':'Invented remembered address','pin':{'latitude':31.5,'longitude':74.3}};
  final paths=<String>[];
  @override
  Future<Response> get(String path,{Map<String,dynamic>? queryParameters})async=>Response(requestOptions:RequestOptions(path:path),data:path=='/request-location'?{'location':location}:{'version':0,'questions':[]});
  @override
  Future<Response> post(String path,{dynamic data})async{
    paths.add(path);location=Map<String,dynamic>.from(data as Map);
    return Response(requestOptions:RequestOptions(path:path),data:{'saved':true,'location':location});
  }
}
