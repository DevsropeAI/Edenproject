import 'package:eden_frontend/core/router/app_router.dart';
import 'package:eden_frontend/features/auth/domain/auth_state.dart';
import 'package:eden_frontend/features/auth/providers/auth_provider.dart';
import 'package:eden_frontend/features/home/marketplace.dart';
import 'package:eden_frontend/features/home/presentation/screens/customer_inspiration_home.dart';
import 'package:eden_frontend/features/home/presentation/screens/customer_shop.dart';
import 'package:eden_frontend/features/home/presentation/screens/notification_inbox.dart';
import 'package:eden_frontend/features/home/presentation/screens/published_projects.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

class _Guest extends AuthNotifier {
  @override
  AuthState build() => const AuthState.unauthenticated();
}

void main() {
  testWidgets(
    'customer home swipes full width collections and opens Shop and Training',
    (tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final container = ProviderContainer(
        overrides: [
          authProvider.overrideWith(_Guest.new),
          notificationInboxProvider.overrideWith((_) async => []),
          savedHomeProvider.overrideWith((_) async => []),
          serviceDetailsProvider.overrideWith(
            (_) async => [
              {'id': 'snow', 'title': 'Snow Removal', 'imageUrl': ''},
            ],
          ),
          publishedProjectsProvider.overrideWith((_) async => []),
          homeContentProvider.overrideWith(
            (_) async => [
              {
                'id': 1,
                'kind': 'idea',
                'title': 'Winter gardens',
                'caption': '',
                'media': [
                  {'id': 'one', 'url': '', 'caption': 'First garden'},
                  {'id': 'two', 'url': '', 'caption': 'Second garden'},
                ],
              },
            ],
          ),
          customerMaterialsProvider.overrideWith(
            (_) async => [
              for (var i = 0; i < 4; i++)
                {
                  'id': '$i',
                  'name': 'Paver $i',
                  'brand': 'Garden brand',
                  'category': 'Pavers',
                  'supplier': 'Garden Pro',
                  'slug': 'garden-pro',
                  'priceCents': 0,
                  'imageUrl': '',
                  'unit': 'item',
                },
            ],
          ),
        ],
      );
      addTearDown(container.dispose);
      final router = container.read(appRouterProvider);
      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: MaterialApp.router(routerConfig: router),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Find professionals'), findsOneWidget);
      expect(find.text('Training'), findsOneWidget);
      expect(find.text('For Pros'), findsOneWidget);
      expect(find.text('1/2'), findsOneWidget);
      final pageView = find.byType(PageView).first;
      expect(tester.getSize(pageView).width, 390);
      await tester.drag(pageView, const Offset(-340, 0));
      await tester.pumpAndSettle();
      expect(find.text('2/2'), findsOneWidget);
      await tester.tap(find.text('Shop'));
      await tester.pumpAndSettle();
      expect(find.byType(CustomerShop), findsOneWidget);
      expect(find.text('Paver 0'), findsWidgets);
      await tester.enterText(find.byType(TextField), 'Paver 3');
      await tester.pumpAndSettle();
      expect(find.text('Paver 0'), findsNothing);
      expect(find.text('Paver 3'), findsWidgets);
      router.pop();
      await tester.pumpAndSettle();
      await tester.tap(find.text('Training'));
      await tester.pumpAndSettle();
      expect(find.byType(CustomerTraining), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );
}
