import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:eden_frontend/features/home/presentation/screens/contractor_workspace.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:eden_frontend/features/home/presentation/screens/contractor_home_screen.dart';

void main() {
  testWidgets(
    'contractor opens reference menu and sections retain navigation',
    (tester) async {
      tester.view.physicalSize = const Size(393, 852);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            contractorWorkspaceProvider.overrideWith((ref) async => []),
          ],
          child: const MaterialApp(home: ContractorHomeScreen()),
        ),
      );
      await tester.tap(find.text('More').last);
      await tester.pumpAndSettle();
      expect(find.text('3D Floor Plans'), findsOneWidget);
      expect(find.text('Time & Expenses'), findsOneWidget);
      expect(find.text('Help'), findsOneWidget);
      expect(find.text('More'), findsNWidgets(2));
      expect(tester.takeException(), isNull);
      await tester.tap(find.text('Tasks'));
      await tester.pumpAndSettle();
      expect(find.text('Tasks'), findsOneWidget);
      expect(find.text('Workspace'), findsOneWidget);
      await tester.tap(find.byType(BackButton));
      await tester.pumpAndSettle();
      expect(find.text('3D Floor Plans'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );
}
