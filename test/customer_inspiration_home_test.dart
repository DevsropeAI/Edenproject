import 'package:dio/dio.dart';
import 'package:eden_frontend/core/network/api_client.dart';
import 'package:eden_frontend/core/storage/secure_storage.dart';
import 'package:eden_frontend/features/home/marketplace.dart';
import 'package:eden_frontend/features/home/presentation/screens/customer_inspiration_home.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

const idea = {
  'id': 2,
  'kind': 'idea',
  'title': 'Sample bathroom ideas',
  'caption': 'Original inspiration',
  'media': [
    {'id': 'p1', 'url': '', 'caption': 'Warm light'},
    {'id': 'p2', 'url': '', 'caption': 'Simple storage'},
  ],
  'body': [],
};
const blog = {
  'id': 3,
  'kind': 'blog',
  'title': 'Sample small-room story',
  'caption': 'Make a little space work harder',
  'coverUrl': '',
  'media': [],
  'body': [
    {
      'type': 'paragraph',
      'text': 'An original sample paragraph with practical ideas.',
    },
    {'type': 'image', 'url': '', 'caption': 'Sample details'},
    {'type': 'paragraph', 'text': 'A second original paragraph.'},
  ],
};

class HomeApi extends ApiClient {
  HomeApi() : super(SecureStorage());
  final calls = <Map<String, dynamic>>[];
  List<Map<String, dynamic>> saved = [];
  @override
  Future<Response> post(String path, {dynamic data}) async {
    calls.add(Map<String, dynamic>.from(data as Map));
    saved = data['saved'] == true
        ? [
            {...idea, 'mediaId': 'p1'},
          ]
        : [];
    return Response(
      requestOptions: RequestOptions(path: path),
      data: {'saved': data['saved']},
    );
  }
}

void main() {
  for (final width in [360.0, 1280.0]) {
    testWidgets('home search opens existing service booking at $width', (
      tester,
    ) async {
      await tester.binding.setSurfaceSize(Size(width, 850));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      final router = GoRouter(
        routes: [
          GoRoute(
            path: '/',
            builder: (_, state) => const CustomerInspirationHome(),
          ),
          GoRoute(
            path: '/service-search',
            builder: (_, state) => const ServiceSearchScreen(),
          ),
          GoRoute(
            path: '/request-service/:service',
            builder: (_, state) =>
                Text('Booking ${(state.extra as Service).name}'),
          ),
        ],
      );
      addTearDown(router.dispose);
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            homeContentProvider.overrideWith((_) async => [idea, blog]),
            savedHomeProvider.overrideWith((_) async => []),
            serviceDetailsProvider.overrideWith(
              (_) async => [
                {'id': 'sample', 'title': 'Sample Service', 'imageUrl': ''},
              ],
            ),
          ],
          child: MaterialApp.router(routerConfig: router),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Find Professionals'), findsOneWidget);
      expect(find.text('Ideas'), findsNothing);
      await tester.tap(find.text('See all ›'));
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextField), 'missing');
      await tester.pump();
      expect(
        find.text('No matching services. Try another service name.'),
        findsOneWidget,
      );
      await tester.enterText(find.byType(TextField), 'Sample');
      await tester.pump();
      await tester.tap(find.text('Sample Service'));
      await tester.pumpAndSettle();
      expect(find.text('Booking sample'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  }
  testWidgets('photo hearts save and remove the selected photo', (
    tester,
  ) async {
    final api = HomeApi();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          apiClientProvider.overrideWithValue(api),
          savedHomeProvider.overrideWith((_) async => api.saved),
        ],
        child: const MaterialApp(
          home: Scaffold(
            body: SingleChildScrollView(child: HomePhotoCollection(item: idea)),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Save idea'));
    await tester.pumpAndSettle();
    expect(api.calls.last, {'contentId': 2, 'mediaId': 'p1', 'saved': true});
    await tester.tap(find.byTooltip('Remove from saved ideas'));
    await tester.pumpAndSettle();
    expect(api.calls.last['saved'], false);
  });
  testWidgets('story renders paragraphs with pictures between them', (
    tester,
  ) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          homePostProvider(3).overrideWith((_) async => blog),
          savedHomeProvider.overrideWith((_) async => []),
        ],
        child: const MaterialApp(home: HomePostScreen(id: 3)),
      ),
    );
    await tester.pumpAndSettle();
    expect(
      find.text('An original sample paragraph with practical ideas.'),
      findsOneWidget,
    );
    await tester.scrollUntilVisible(
      find.text('A second original paragraph.'),
      300,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('A second original paragraph.'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
