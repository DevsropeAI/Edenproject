import 'package:dio/dio.dart';
import 'package:eden_frontend/core/network/api_client.dart';
import 'package:eden_frontend/core/storage/secure_storage.dart';
import 'package:eden_frontend/features/auth/presentation/screens/professional_signup_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

class _Catalog extends ApiClient {
  _Catalog() : super(SecureStorage());

  @override
  Future<Response> get(
    String path, {
    Map<String, dynamic>? queryParameters,
  }) async => Response(
    requestOptions: RequestOptions(path: path),
    data: [
      {'id': 'electric', 'title': 'Electrical', 'iconKey': 'electrical'},
      {'id': 'garden', 'title': 'Landscaping', 'iconKey': 'landscaping'},
    ],
  );
}

void main() {
  testWidgets('full-screen signup service picker keeps choices when closed', (
    tester,
  ) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [apiClientProvider.overrideWithValue(_Catalog())],
        child: const MaterialApp(home: ProfessionalSignupScreen()),
      ),
    );
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Select services'));
    await tester.tap(find.text('Select services'));
    await tester.pumpAndSettle();
    expect(find.byType(CloseButton), findsOneWidget);
    expect(find.byIcon(Icons.electrical_services_outlined), findsOneWidget);
    await tester.enterText(find.byType(TextField).last, 'land');
    await tester.pumpAndSettle();
    expect(find.text('Electrical'), findsNothing);
    await tester.tap(find.text('Landscaping'));
    await tester.pumpAndSettle();
    await tester.tap(find.byType(CloseButton));
    await tester.pumpAndSettle();
    expect(find.text('1 selected'), findsOneWidget);
    await tester.tap(find.text('Select services'));
    await tester.pumpAndSettle();
    expect(
      tester
          .widget<CheckboxListTile>(
            find.byKey(const ValueKey('service-garden')),
          )
          .value,
      isTrue,
    );
  });
}
