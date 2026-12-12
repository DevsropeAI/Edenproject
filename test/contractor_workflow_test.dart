import 'package:eden_frontend/features/home/presentation/screens/contractor_home_screen.dart';
import 'package:eden_frontend/features/home/presentation/screens/contractor_workspace.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

final work = <Map<String, dynamic>>[
  {
    'id': '8',
    'title': 'Assigned snow lead',
    'stage': 'lead',
    'customerName': 'Customer One',
    'bookingStatus': 'searching',
    'request': {
      'purpose': 'Clear driveway',
      'property': {'address': '123 Maple Street'},
    },
    'quotation': {'status': 'pending', 'totalCents': 12000, 'currency': 'CAD'},
    'tasks': <Map<String, dynamic>>[],
  },
  {
    'id': '5',
    'title': 'Admin converted project',
    'workflowStatus': 'Permitting',
    'statusColor': '#39C5BC',
    'stage': 'project',
    'customerName': 'Customer Two',
    'bookingStatus': 'searching',
    'request': {
      'property': {'address': '456 Pine Street'},
    },
    'tasks': [
      {
        'id': 'task1',
        'title': 'Install cabinets',
        'status': 'scheduled',
        'instructions': 'Use approved plan',
        'startsAt': '2026-12-20T14:00:00Z',
        'endsAt': '2026-12-20T18:00:00Z',
        'timeZone': 'America/Toronto',
      },
    ],
  },
];
void main() {
  dashboardTests();
  testWidgets(
    'assigned lead with pending quote and admin project appear in separate tabs',
    (tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            contractorWorkspaceProvider.overrideWith((ref) async => work),
          ],
          child: const MaterialApp(home: ContractorHomeScreen()),
        ),
      );
      await tester.tap(find.text('Leads').last);
      await tester.pumpAndSettle();
      expect(find.text('Assigned snow lead'), findsOneWidget);
      expect(find.text('Admin converted project'), findsNothing);
      await tester.tap(find.text('Converted (1)'));
      await tester.pumpAndSettle();
      expect(find.text('Admin converted project'), findsOneWidget);
      await tester.tap(find.text('Active leads (1)'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Assigned snow lead'));
      await tester.pumpAndSettle();
      expect(find.text('Clear driveway'), findsOneWidget);
      await tester.tap(find.text('Estimates'));
      await tester.pumpAndSettle();
      expect(find.text('pending'), findsOneWidget);
      expect(find.text('CAD 120.00'), findsOneWidget);
      expect(find.text('Convert to project'), findsNothing);
      await tester.pageBack();
      await tester.pumpAndSettle();
      await tester.tap(find.text('Projects'));
      await tester.pumpAndSettle();
      expect(find.text('Admin converted project'), findsOneWidget);
      expect(find.text('Assigned snow lead'), findsNothing);
      await tester.tap(find.text('Admin converted project'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Tasks'));
      await tester.pumpAndSettle();
      expect(find.text('Install cabinets'), findsOneWidget);
      expect(find.text('Use approved plan'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );
  for (final section in ['Tasks', 'Schedule'])
    testWidgets('$section menu shows admin assigned task', (tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            contractorWorkspaceProvider.overrideWith((ref) async => work),
          ],
          child: const MaterialApp(home: ContractorHomeScreen()),
        ),
      );
      await tester.tap(find.text('More'));
      await tester.pumpAndSettle();
      await tester.tap(find.text(section));
      await tester.pumpAndSettle();
      expect(find.text('Install cabinets'), findsOneWidget);
      if (section == 'Schedule') {
        expect(find.text('scheduled'), findsOneWidget);
        expect(find.text('All scheduled work'), findsOneWidget);
        expect(tester.takeException(), isNull);
        return;
      }
      expect(find.text('scheduled'), findsNWidgets(2));
      await tester.ensureVisible(find.text('completed').first);
      await tester.pumpAndSettle();
      await tester.tap(find.text('completed').first);
      await tester.pumpAndSettle();
      expect(find.text('Install cabinets'), findsNothing);
      await tester.ensureVisible(find.text('all').first);
      await tester.pumpAndSettle();
      await tester.tap(find.text('all').first);
      await tester.pumpAndSettle();
      expect(find.text('Install cabinets'), findsOneWidget);
      expect(find.textContaining('Admin converted project'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
}

void dashboardTests() {
  for (final width in [390.0, 1280.0])
    testWidgets('home workspace is populated and read only at $width', (
      tester,
    ) async {
      tester.view.physicalSize = Size(width, 900);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            contractorWorkspaceProvider.overrideWith((ref) async => work),
          ],
          child: const MaterialApp(home: ContractorHomeScreen()),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Projects (1)'), findsOneWidget);
      expect(find.text('Leads (1)'), findsOneWidget);
      expect(find.text('Your workspace'), findsOneWidget);
      expect(find.text('+ New task'), findsNothing);
      expect(tester.takeException(), isNull);
      await tester.tap(find.text('Projects').last);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Admin converted project'));
      await tester.pumpAndSettle();
      expect(find.text('Status: Permitting'), findsOneWidget);
      expect(find.text('Convert to project'), findsNothing);
      expect(tester.takeException(), isNull);
    });
}
