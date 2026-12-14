import 'package:eden_frontend/features/home/presentation/screens/customer_inspiration_home.dart';
import 'package:eden_frontend/features/home/presentation/screens/published_projects.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

final project = <String, dynamic>{
  'id': 'sample',
  'title': 'Complete renovation',
  'description': 'Project description',
  'photos': [
    {
      'id': 'photo-one',
      'title': 'Bathroom overview',
      'description': 'Full room and ceiling',
    },
    {
      'id': 'photo-two',
      'title': 'Kitchen overview',
      'description': 'Entire kitchen layout',
    },
  ],
};
void main() {
  for (final width in [390.0, 1280.0]) {
    testWidgets(
      'project keeps slider, adds uncropped scrolling photos and zoom canvas at $width',
      (tester) async {
        tester.view.physicalSize = Size(width, 900);
        tester.view.devicePixelRatio = 1;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);
        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              publishedProjectsProvider.overrideWith((_) async => [project]),
            ],
            child: const MaterialApp(
              home: PublishedProjectsScreen(slug: 'sample'),
            ),
          ),
        );
        await tester.pumpAndSettle();
        expect(find.byType(ProjectPhotoSlider), findsOneWidget);
        final list = find
            .descendant(
              of: find.byType(ProjectDetailsGallery),
              matching: find.byType(Scrollable),
            )
            .first;
        await tester.scrollUntilVisible(
          find.byKey(const ValueKey('open-project-photo-0')),
          300,
          scrollable: list,
        );
        await tester.pumpAndSettle();
        final inline = tester.widget<HomePicture>(
          find.descendant(
            of: find.byKey(const ValueKey('open-project-photo-0')),
            matching: find.byType(HomePicture),
          ),
        );
        expect(inline.fit, BoxFit.fitWidth);
        await tester.tap(find.byKey(const ValueKey('open-project-photo-0')));
        await tester.pumpAndSettle();
        expect(find.byType(ProjectPhotoCanvas), findsOneWidget);
        expect(find.text('Photo 1 of 2'), findsOneWidget);
        final viewer = tester.widget<InteractiveViewer>(
          find.byType(InteractiveViewer),
        );
        expect(viewer.maxScale, 5);
        expect(
          tester
              .widget<HomePicture>(
                find.descendant(
                  of: find.byType(InteractiveViewer),
                  matching: find.byType(HomePicture),
                ),
              )
              .fit,
          BoxFit.contain,
        );
        viewer.transformationController!.value = Matrix4.identity()
          ..scaleByDouble(2, 2, 2, 1);
        await tester.pump();
        await tester.tap(find.byTooltip('Reset zoom'));
        await tester.pump();
        expect(viewer.transformationController!.value.getMaxScaleOnAxis(), 1);
        await tester.tap(find.text('Next'));
        await tester.pumpAndSettle();
        expect(find.text('Photo 2 of 2'), findsOneWidget);
        await tester.tap(find.byTooltip('Close photo'));
        await tester.pumpAndSettle();
        expect(find.byType(ProjectPhotoCanvas), findsNothing);
        await tester.scrollUntilVisible(
          find.byKey(const ValueKey('open-project-photo-1')),
          300,
          scrollable: list,
        );
        await tester.pumpAndSettle();
        expect(find.text('Photo 2 of 2'), findsOneWidget);
        await tester.tap(find.byKey(const ValueKey('open-project-photo-1')));
        await tester.pumpAndSettle();
        expect(find.text('Photo 2 of 2'), findsOneWidget);
        expect(tester.takeException(), isNull);
      },
    );
  }
}
