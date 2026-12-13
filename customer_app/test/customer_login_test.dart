import 'package:dio/dio.dart';
import 'package:eden_frontend/app.dart';
import 'package:eden_frontend/core/network/api_client.dart';
import 'package:eden_frontend/core/router/app_router.dart';
import 'package:eden_frontend/core/storage/secure_storage.dart';
import 'package:eden_frontend/features/auth/data/repositories/auth_repository.dart';
import 'package:eden_frontend/features/auth/presentation/screens/login_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

class LoginApi extends ApiClient {
  LoginApi() : super(SecureStorage());
  @override
  Future<Response> get(
    String path, {
    Map<String, dynamic>? queryParameters,
  }) async => Response(
    requestOptions: RequestOptions(path: path),
    data: path == '/website-projects'
        ? {'projects': [], 'categories': []}
        : path == '/preferences' || path == '/account-options'
        ? <String, dynamic>{}
        : [],
  );
}

class LoginRepository extends AuthRepository {
  LoginRepository(ApiClient api) : super(api, SecureStorage());
  bool failLogin = false;
  @override
  Future<Map<String, dynamic>?> restore() async => null;
  @override
  Future<Map<String, dynamic>> login(String email, String password) async {
    await Future<void>.delayed(const Duration(milliseconds: 50));
    if (failLogin) throw StateError('Rejected login');
    return {
      'id': 'customer',
      'email': email,
      'name': 'Customer',
      'role': 'customer',
      'phone': '',
      'area': '',
      'service': '',
    };
  }
}

void main() {
  testWidgets(
    'pushed login completes async authentication and opens intended orders page',
    (tester) async {
      tester.view.physicalSize = const Size(427, 952);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final api = LoginApi(), repository = LoginRepository(LoginApi());
      final c = ProviderContainer(
        overrides: [
          apiClientProvider.overrideWithValue(api),
          authRepositoryProvider.overrideWithValue(repository),
        ],
      );
      addTearDown(c.dispose);
      await tester.pumpWidget(
        UncontrolledProviderScope(container: c, child: const EdenApp()),
      );
      await tester.pumpAndSettle();
      final router = c.read(appRouterProvider);
      router.push('/login?from=%2Fbookings');
      await tester.pumpAndSettle();
      expect(find.byType(LoginScreen), findsOneWidget);
      await tester.enterText(
        find.byType(TextFormField).first,
        'customer@example.test',
      );
      await tester.enterText(find.byType(TextFormField).at(1), 'password');
      await tester.ensureVisible(find.text('Sign in').last);
      await tester.tap(find.text('Sign in').last);
      await tester.pumpAndSettle();
      expect(find.byType(LoginScreen), findsNothing);
      expect(router.routeInformationProvider.value.uri.path, '/bookings');
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox.shrink());
    },
  );
  testWidgets(
    'direct login and signup each provide a way back to public browsing',
    (tester) async {
      final api = LoginApi();
      final c = ProviderContainer(
        overrides: [
          apiClientProvider.overrideWithValue(api),
          authRepositoryProvider.overrideWithValue(LoginRepository(api)),
        ],
      );
      addTearDown(c.dispose);
      await tester.pumpWidget(
        UncontrolledProviderScope(container: c, child: const EdenApp()),
      );
      await tester.pumpAndSettle();
      final router = c.read(appRouterProvider);
      router.go('/login');
      await tester.pumpAndSettle();
      await tester.tap(find.byTooltip('Back').first);
      await tester.pumpAndSettle();
      expect(router.routeInformationProvider.value.uri.path, '/customer-home');
      router.go('/register/customer');
      await tester.pumpAndSettle();
      await tester.tap(find.text('Back').first);
      await tester.pumpAndSettle();
      expect(router.routeInformationProvider.value.uri.path, '/customer-home');
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox.shrink());
    },
  );
}
