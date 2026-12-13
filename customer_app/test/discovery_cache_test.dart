import 'package:dio/dio.dart';
import 'package:eden_frontend/core/network/api_client.dart';
import 'package:eden_frontend/core/storage/secure_storage.dart';
import 'package:eden_frontend/features/auth/providers/auth_provider.dart';
import 'package:eden_frontend/features/home/marketplace.dart';
import 'package:eden_frontend/features/home/presentation/screens/customer_inspiration_home.dart';
import 'package:eden_frontend/features/home/presentation/screens/published_projects.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'customer_access_test.dart' show GuestAuth;

class CatalogueApi extends ApiClient {
  CatalogueApi() : super(SecureStorage());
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
          ? {
              'projects': [
                {
                  'id': 'bright-kitchen',
                  'title': 'Bright kitchen',
                  'photos': [
                    {'id': 'photo1', 'title': 'Kitchen'},
                  ],
                },
              ],
            }
          : [],
    );
  }
}

void main() {
  testWidgets(
    'public catalogue stays cached across minutes and screen revisits; explicit refresh fetches again',
    (tester) async {
      final api = CatalogueApi();
      final c = ProviderContainer(
        overrides: [
          apiClientProvider.overrideWithValue(api),
          authProvider.overrideWith(GuestAuth.new),
        ],
      );
      addTearDown(c.dispose);
      final sub = c.listen(serviceDetailsProvider, (_, _) {});
      await c.read(serviceDetailsProvider.future);
      await c.read(homeContentProvider.future);
      expect(
        (await c.read(publishedProjectsProvider.future)).single['id'],
        'bright-kitchen',
      );
      sub.close();
      await tester.pump(const Duration(minutes: 5));
      await c.read(serviceDetailsProvider.future);
      await c.read(homeContentProvider.future);
      expect(api.calls.where((p) => p == '/services').length, 1);
      expect(api.calls.where((p) => p == '/home-content').length, 1);
      c.invalidate(serviceDetailsProvider);
      await c.read(serviceDetailsProvider.future);
      expect(api.calls.where((p) => p == '/services').length, 2);
    },
  );
}
