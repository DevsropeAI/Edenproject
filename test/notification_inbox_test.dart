import 'package:dio/dio.dart';
import 'package:eden_frontend/core/network/api_client.dart';
import 'package:eden_frontend/core/storage/secure_storage.dart';
import 'package:eden_frontend/features/auth/data/models/user.dart';
import 'package:eden_frontend/features/auth/domain/auth_state.dart';
import 'package:eden_frontend/features/auth/providers/auth_provider.dart';
import 'package:eden_frontend/features/home/presentation/screens/notification_inbox.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

class InboxAuth extends AuthNotifier {
  @override
  AuthState build() => const AuthState.authenticated(
    User(
      id: 'invented-customer',
      email: 'sample@example.test',
      name: 'Sample Customer',
      role: 'customer',
    ),
  );
}

class InboxApi extends ApiClient {
  InboxApi() : super(SecureStorage());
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
  for (final width in [360.0, 1280.0]) {
    testWidgets(
      'quotation inbox filters and opens the correct service at $width',
      (tester) async {
        await tester.binding.setSurfaceSize(Size(width, 900));
        addTearDown(() => tester.binding.setSurfaceSize(null));
        final api = InboxApi();
        final router = GoRouter(
          initialLocation: '/notifications',
          routes: [
            GoRoute(
              path: '/notifications',
              builder: (_, _) => const NotificationInboxScreen(),
            ),
            GoRoute(
              path: '/quotations/7',
              builder: (_, _) =>
                  const Scaffold(body: Text('Correct quotation opened')),
            ),
          ],
        );
        addTearDown(router.dispose);
        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              authProvider.overrideWith(InboxAuth.new),
              apiClientProvider.overrideWithValue(api),
              notificationInboxProvider.overrideWith(
                (_) async => [
                  {
                    'id': 'q:7',
                    'category': 'quotations',
                    'title': 'Quotation 1 - Example cleaning',
                    'bookingId': 7,
                    'message': 'Review your quotation',
                    'path': '/quotations/7',
                    'readAt': null,
                  },
                  {
                    'id': 'a:8',
                    'category': 'jobs',
                    'title': 'Contractor assigned - Example garden',
                    'bookingId': 8,
                    'message': 'Awaiting acceptance',
                    'path': '/bookings/8',
                    'readAt': null,
                  },
                ],
              ),
            ],
            child: MaterialApp.router(routerConfig: router),
          ),
        );
        await tester.pumpAndSettle();
        expect(
          find.text('Contractor assigned - Example garden'),
          findsOneWidget,
        );
        await tester.tap(find.text('Quotations (1)'));
        await tester.pumpAndSettle();
        expect(find.text('Contractor assigned - Example garden'), findsNothing);
        await tester.tap(find.text('Quotation 1 - Example cleaning'));
        await tester.pumpAndSettle();
        expect(api.reads, ['q:7']);
        expect(find.text('Correct quotation opened'), findsOneWidget);
        expect(tester.takeException(), isNull);
      },
    );
  }
}
