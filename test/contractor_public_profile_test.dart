import 'package:eden_frontend/features/home/presentation/screens/contractor_workspace.dart';
import 'package:eden_frontend/features/home/presentation/screens/contractor_public_profile.dart';
import 'package:eden_frontend/features/home/presentation/screens/contractor_home_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets(
    'Profile menu opens own public showcase with mobile website sections',
    (tester) async {
      tester.view.physicalSize = const Size(360, 800);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            contractorWorkspaceProvider.overrideWith((ref) async => []),
            contractorPublicProfileProvider.overrideWith(
              (ref) async => {
                'slug': 'sample-business',
                'businessName': 'Sample Business',
                'about': 'Our business introduction.',
                'services': ['Renovations'],
                'areas': ['Toronto'],
                'credentials': [
                  {'name': 'Licensed'},
                ],
                'ideabooks': [
                  {'name': 'Ideas', 'imageCount': 0},
                ],
                'stats': {'totalProjects': 2, 'totalFollowers': 4},
              },
            ),
          ],
          child: const MaterialApp(home: ContractorHomeScreen()),
        ),
      );
      await tester.tap(find.text('More'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Profile'));
      await tester.pumpAndSettle();
      expect(find.text('Sample Business'), findsWidgets);
      expect(find.text('Our business introduction.'), findsOneWidget);
      expect(find.text('About Us'), findsOneWidget);
      expect(find.text('Share'), findsOneWidget);
      expect(tester.takeException(), isNull);
      await tester.ensureVisible(find.text('Business Details'));
      await tester.pumpAndSettle();
      expect(find.text('Business Name'), findsOneWidget);
      expect(find.text('Services Provided'), findsOneWidget);
      expect(find.text('Areas Served'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('unpublished profile provides an explicit state', (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          contractorPublicProfileProvider.overrideWith((ref) async => null),
        ],
        child: const MaterialApp(
          home: Scaffold(body: ContractorPublicProfile()),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.textContaining('has not been published'), findsOneWidget);
  });
}
