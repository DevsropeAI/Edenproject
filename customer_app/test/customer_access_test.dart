import 'package:eden_frontend/core/network/api_client.dart';
import 'package:eden_frontend/core/storage/secure_storage.dart';
import 'package:eden_frontend/core/router/app_router.dart';
import 'package:eden_frontend/features/auth/domain/auth_state.dart';
import 'package:eden_frontend/features/auth/data/models/user.dart';
import 'package:eden_frontend/features/auth/providers/auth_provider.dart';
import 'package:eden_frontend/features/home/marketplace.dart';
import 'package:eden_frontend/features/home/presentation/screens/customer_inspiration_home.dart';
import 'package:eden_frontend/features/home/presentation/screens/customer_project_feed.dart';
import 'package:eden_frontend/features/home/presentation/screens/customer_pros.dart';
import 'package:eden_frontend/features/home/presentation/screens/published_projects.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:dio/dio.dart';

class GuestAuth extends AuthNotifier {
  @override
  AuthState build() => const AuthState.unauthenticated();
  void signIn() => state = const AuthState.authenticated(
    User(
      id: 'customer',
      email: 'customer@example.test',
      name: 'Customer',
      role: 'customer',
    ),
  );
}

class PublicApi extends ApiClient {
  PublicApi() : super(SecureStorage());
  final calls = <String>[];
  @override
  Future<Response> get(
    String path, {
    Map<String, dynamic>? queryParameters,
  }) async {
    calls.add(path);
    return Response(
      requestOptions: RequestOptions(path: path),
      data: path == '/services'
          ? [
              {'id': 'snow', 'title': 'Snow Removal', 'priceCents': 4500},
            ]
          : path == '/website-projects'
          ? {'projects': []}
          : path == '/public-contractors'
          ? {
              'professionals': [
                {
                  'slug': 'winter-pro',
                  'name': 'Winter Pros',
                  'serviceIds': ['snow'],
                  'areas': ['Toronto'],
                },
                {
                  'slug': 'paint-pro',
                  'name': 'Paint Pros',
                  'serviceIds': ['painting'],
                  'areas': ['Toronto'],
                },
              ],
              'projects': [],
            }
          : path == '/public-contractors/winter-pro'
          ? {
              'slug': 'winter-pro',
              'businessName': 'Winter Pros',
              'about': 'Published snow removal profile.',
            }
          : [],
    );
  }
}

const idea = {
  'id': 1,
  'kind': 'idea',
  'title': 'Kitchen inspiration',
  'caption': 'Natural light',
  'coverUrl': '',
  'media': [
    {'id': 'photo', 'url': '', 'caption': 'Kitchen'},
  ],
  'body': [],
};
void main() {
  for (final width in [390.0, 1280.0]) {
    testWidgets('guest discovery and ideas are visible at $width', (
      tester,
    ) async {
      tester.view.physicalSize = Size(width, 900);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final api = PublicApi();
      final container = ProviderContainer(
        overrides: [
          authProvider.overrideWith(GuestAuth.new),
          apiClientProvider.overrideWithValue(api),
          homeContentProvider.overrideWith((_) async => [idea]),
          customerProjectFeedProvider.overrideWith(
            (_) async => {
              'items': [idea],
              'hasMore': false,
            },
          ),
          publishedCatalogProvider.overrideWith(
            (_) async => {
              'categories': [
                {
                  'id': 'rooms',
                  'slug': 'rooms',
                  'name': 'Rooms',
                  'parentId': null,
                  'hasImage': false,
                },
                {
                  'id': 'kitchen',
                  'slug': 'kitchen',
                  'name': 'Kitchen',
                  'parentId': 'rooms',
                  'hasImage': false,
                },
              ],
              'projects': [
                {
                  'id': 'sample-house',
                  'title': 'Published home renovation',
                  'description': 'Admin published project details',
                  'category': 'kitchen',
                  'categoryName': 'Kitchen',
                  'typeSlug': 'rooms',
                  'photos': [
                    {'id': 'photo-one', 'title': 'Kitchen view one'},
                    {'id': 'photo-two', 'title': 'Kitchen view two'},
                  ],
                },
              ],
            },
          ),
          serviceDetailsProvider.overrideWith(
            (_) async => [
              {'id': 'snow', 'title': 'Snow Removal', 'imageUrl': ''},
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
      expect(find.text('Shop'), findsOneWidget);
      expect(find.text('Training'), findsOneWidget);
      expect(find.text('Pros'), findsOneWidget);
      await tester.tap(find.text('Pros'));
      await tester.pumpAndSettle();
      expect(find.byType(ProsServicesScreen), findsOneWidget);
      await tester.enterText(find.byType(TextField), 'unknown service');
      await tester.pumpAndSettle();
      expect(
        find.text('No matching services. Try a different search.'),
        findsOneWidget,
      );
      await tester.enterText(find.byType(TextField), 'snow');
      await tester.pumpAndSettle();
      await tester.tap(find.text('Snow Removal'));
      await tester.pumpAndSettle();
      expect(find.text('See local pros'), findsOneWidget);
      await tester.enterText(
        find.widgetWithText(TextFormField, 'City or service area'),
        'Toronto',
      );
      await tester.tap(find.text('Apply'));
      await tester.pumpAndSettle();
      expect(find.text('Winter Pros'), findsOneWidget);
      expect(find.text('Paint Pros'), findsNothing);
      await tester.enterText(find.byType(TextField), 'no such professional');
      await tester.pumpAndSettle();
      expect(find.text('Winter Pros'), findsNothing);
      await tester.enterText(find.byType(TextField), 'winter');
      await tester.pumpAndSettle();
      await tester.tap(find.text('Winter Pros').last);
      await tester.pumpAndSettle();
      expect(find.text('Professional profile'), findsOneWidget);
      expect(find.text('Published snow removal profile.'), findsOneWidget);
      expect(api.calls, contains('/public-contractors/winter-pro'));
      router.pop();
      router.pop();
      router.pop();
      await tester.pumpAndSettle();
      router.push('/request-service/snow');
      await tester.pumpAndSettle();
      expect(find.text('Welcome to Quality Copilot'), findsOneWidget);
      router.go('/customer-home');
      await tester.pumpAndSettle();
      await tester.scrollUntilVisible(
        find.byType(HomePhotoCollection),
        300,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.pumpAndSettle();
      expect(find.byType(HomePhotoCollection), findsOneWidget);
      expect(find.text('1/1'), findsWidgets);
      expect(
        Theme.of(tester.element(find.byType(Scaffold).last))
            .scaffoldBackgroundColor,
        Colors.white,
      );
      expect(find.text('Profile'), findsOneWidget);
      expect(api.calls, isNot(contains('/home-saved')));
      await tester.ensureVisible(find.text('Ideas'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Ideas'));
      await tester.pumpAndSettle();
      expect(find.byType(ProjectIdeasScreen), findsOneWidget);
      expect(find.text('Browse photos by category'), findsOneWidget);
      await tester.tap(find.text('Rooms').last);
      await tester.pumpAndSettle();
      expect(
        tester
            .widget<ProjectIdeasScreen>(find.byType(ProjectIdeasScreen))
            .categorySlug,
        'rooms',
      );
      await tester.tap(find.widgetWithText(ChoiceChip, 'Kitchen'));
      await tester.pumpAndSettle();
      expect(find.text('1/2'), findsOneWidget);
      await tester.ensureVisible(find.byTooltip('Next photo'));
      await tester.tap(find.byTooltip('Next photo'));
      await tester.pumpAndSettle();
      expect(find.text('2/2'), findsOneWidget);
      expect(find.text('Kitchen view two'), findsWidgets);
      expect(tester.takeException(), isNull);
      router.go('/projects/sample-house');
      await tester.pumpAndSettle();
      expect(find.text('Published home renovation'), findsOneWidget);
      expect(find.text('Admin published project details'), findsOneWidget);
      expect(
        router.routeInformationProvider.value.uri.path,
        '/projects/sample-house',
      );
      router.go('/request-service/snow');
      await tester.pumpAndSettle();
      expect(router.routeInformationProvider.value.uri.path, '/login');
      expect(
        router.routeInformationProvider.value.uri.queryParameters['from'],
        '/request-service/snow',
      );
      (container.read(authProvider.notifier) as GuestAuth).signIn();
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 100));
      expect(
        router.routeInformationProvider.value.uri.path,
        '/request-service/snow',
      );
      await tester.pumpWidget(const SizedBox.shrink());
    });
  }
}
