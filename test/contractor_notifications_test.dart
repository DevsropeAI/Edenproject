import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:eden_frontend/core/network/api_client.dart';
import 'package:eden_frontend/core/storage/secure_storage.dart';
import 'package:eden_frontend/features/auth/providers/auth_provider.dart';
import 'package:eden_frontend/features/auth/domain/auth_state.dart';
import 'package:eden_frontend/features/auth/data/models/user.dart';
import 'package:eden_frontend/features/home/presentation/screens/contractor_home_screen.dart';
import 'package:eden_frontend/features/home/presentation/screens/contractor_workspace.dart';
import 'package:eden_frontend/features/home/presentation/screens/notification_inbox.dart';

bool signedOut = false;

class ContractorTestAuth extends AuthNotifier {
  @override
  AuthState build() => const AuthState.authenticated(
    User(
      id: 'worker',
      email: 'contractor@example.test',
      name: 'Contractor',
      role: 'contractor',
    ),
  );
  @override
  Future<void> logout() async {
    signedOut = true;
    state = const AuthState.unauthenticated();
  }
}

class NotificationApi extends ApiClient {
  NotificationApi() : super(SecureStorage());
  final reads = <String>[];
  @override
  Future<Response> post(String path, {dynamic data}) async {
    expect(path, '/notifications/read');
    reads.addAll((data['ids'] as List).cast<String>());
    return Response(
      requestOptions: RequestOptions(path: path),
      data: {'read': true},
    );
  }
}

void main() {
  testWidgets(
    'bell shows unread schedule, opens history and follows read notification to assigned work',
    (tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final api = NotificationApi();
      final router = GoRouter(
        initialLocation: '/contractor-home',
        routes: [
          GoRoute(
            path: '/contractor-home',
            builder: (_, _) => const ContractorHomeScreen(),
          ),
          GoRoute(
            path: '/notifications',
            builder: (_, _) => const NotificationInboxScreen(),
          ),
          GoRoute(
            path: '/contractor-work/:id',
            builder: (_, s) =>
                Scaffold(body: Text('Assigned work ${s.pathParameters['id']}')),
          ),
        ],
      );
      addTearDown(router.dispose);
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            authProvider.overrideWith(ContractorTestAuth.new),
            apiClientProvider.overrideWithValue(api),
            contractorWorkspaceProvider.overrideWith((ref) async => []),
            notificationInboxProvider.overrideWith(
              (ref) async => [
                {
                  'id': 'task:1:2',
                  'title': 'Schedule updated',
                  'message': 'Inspect property tomorrow',
                  'category': 'schedules',
                  'bookingId': 7,
                  'path': '/contractor-work/7',
                  'readAt': api.reads.contains('task:1:2') ? 'read' : null,
                },
              ],
            ),
          ],
          child: MaterialApp.router(routerConfig: router),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.byTooltip('Notifications, 1 unread'), findsOneWidget);
      await tester.tap(find.byTooltip('Notifications, 1 unread'));
      await tester.pumpAndSettle();
      expect(find.text('Schedule updated'), findsOneWidget);
      await tester.ensureVisible(find.text('Schedule updated'));
      await tester.tap(find.text('Schedule updated'));
      await tester.pumpAndSettle();
      expect(api.reads, ['task:1:2']);
      expect(find.text('Assigned work 7'), findsOneWidget);
      router.pop();
      await tester.pumpAndSettle();
      router.pop();
      await tester.pumpAndSettle();
      expect(find.byTooltip('Notifications, 1 unread'), findsNothing);
      expect(tester.takeException(), isNull);
    },
  );
  testWidgets('More sign out returns to login', (tester) async {
    signedOut = false;
    final router = GoRouter(
      initialLocation: '/contractor-home',
      routes: [
        GoRoute(
          path: '/contractor-home',
          builder: (_, _) => const ContractorHomeScreen(),
        ),
        GoRoute(
          path: '/login',
          builder: (_, _) => const Scaffold(body: Text('Login screen')),
        ),
      ],
    );
    addTearDown(router.dispose);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authProvider.overrideWith(ContractorTestAuth.new),
          contractorWorkspaceProvider.overrideWith((ref) async => []),
          notificationInboxProvider.overrideWith((ref) async => []),
        ],
        child: MaterialApp.router(routerConfig: router),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('More'));
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(
      find.text('Sign out'),
      150,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.tap(find.text('Sign out'));
    await tester.pumpAndSettle();
    expect(signedOut, isTrue);
    expect(find.text('Login screen'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
