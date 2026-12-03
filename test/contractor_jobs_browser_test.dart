import 'package:eden_frontend/features/home/marketplace.dart';
import 'package:eden_frontend/features/home/presentation/screens/contractor_jobs_browser.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

Booking job(
  int id, {
  JobStatus status = JobStatus.searching,
  String? dispatch,
  bool pin = true,
  String bookingType = 'one_time',
}) => Booking(
  id: id,
  property: Property(
    id,
    'Home $id',
    '$id Main Street, Lahore',
    'Large',
    '',
    pin: pin ? (latitude: 31.5 + id / 100, longitude: 74.3) : null,
  ),
  service: Service.snow,
  date: DateTime(2026, 11, 25),
  scheduledDate: '2026-11-25',
  total: 45,
  notes: '',
  status: status,
  dispatchStatus: dispatch,
  bookingType: bookingType,
);

void main() {
  test('newest offers sort by creation ID, not service date, location or input position', () {
    final jobs = [
      job(2),
      job(9, pin: false),
      job(5),
      job(1, status: JobStatus.accepted),
    ];
    expect(
      contractorTabJobs(
        jobs,
        ContractorJobTab.available,
        true,
      ).map((j) => j.id),
      [9, 5, 2],
    );
    expect(jobs.map((j) => j.id), [2, 9, 5, 1]);
    expect(
      contractorTabJobs(
        [job(1, status: JobStatus.accepted), job(7, status: JobStatus.enRoute)],
        ContractorJobTab.active,
        true,
      ).map((j) => j.id),
      [1, 7],
    );
  });
  for (final width in [800.0, 1100.0, 1440.0]) {
    for (final status in [
      JobStatus.searching,
      JobStatus.enRoute,
      JobStatus.completed,
    ]) {
      testWidgets(
        'desktop preview uses full width and side-by-side details at $width for ${status.name}',
        (tester) async {
          await tester.binding.setSurfaceSize(Size(width, 1000));
          addTearDown(() => tester.binding.setSurfaceSize(null));
          int opened = 0;
          await tester.pumpWidget(
            MaterialApp(
              theme: ThemeData.dark(),
              home: Scaffold(
                body: SingleChildScrollView(
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: ContractorJobDesktopPreview(
                      booking: job(1, status: status),
                      onOpen: () => opened++,
                    ),
                  ),
                ),
              ),
            ),
          );
          await tester.pumpAndSettle();
          final preview = tester.getRect(
            find.byKey(const Key('desktop-job-preview')),
          );
          expect(preview.width, width - 32);
          final left = tester.getTopLeft(
            find.byKey(const Key('desktop-job-project')),
          );
          final right = tester.getTopLeft(
            find.byKey(const Key('desktop-job-property')),
          );
          expect(left.dx, lessThan(right.dx));
          expect(left.dy, closeTo(right.dy, 1));
          await tester.tap(find.text('View job details'));
          expect(opened, 1);
          expect(tester.takeException(), isNull);
        },
      );
    }
  }
  testWidgets(
    'new offer arrives at the start without changing the selected job',
    (tester) async {
      final jobs = ValueNotifier([job(1), job(2), job(3)]);
      await tester.binding.setSurfaceSize(const Size(480, 1100));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: SingleChildScrollView(
              child: ValueListenableBuilder<List<Booking>>(
                valueListenable: jobs,
                builder: (_, values, child) => ContractorJobsBrowser(
                  jobs: values,
                  available: true,
                  onAvailabilityChanged: (_) {},
                  onRefresh: () {},
                  onOpen: (_) {},
                  mapBuilder: (values, selected, select) =>
                      Text('Selection: $selected'),
                ),
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('job-card-3')));
      await tester.pumpAndSettle();
      jobs.value = [...jobs.value, job(10)];
      await tester.pumpAndSettle();
      expect(find.text('Selection: 3'), findsOneWidget);
      expect(
        tester.getTopLeft(find.byKey(const Key('job-card-10'))).dx,
        greaterThanOrEqualTo(0),
      );
      expect(
        tester.getTopLeft(find.byKey(const Key('job-card-10'))).dx,
        lessThan(100),
      );
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox());
      jobs.dispose();
    },
  );
  test('available and active jobs map all saved customer pins alongside the self circle', () {
    for (final status in [JobStatus.searching, JobStatus.enRoute]) {
      final markers = contractorJobMarkers(
        [job(1, status: status), job(2, status: status), job(3, pin: false)],
        position: (latitude: 31.51, longitude: 74.3),
      );
      expect(markers.map((marker) => marker['id']), ['self', 'job-1', 'job-2']);
      expect(markers.first['kind'], 'contractor');
      expect(
        markers[1]['kind'],
        status == JobStatus.searching ? 'customer' : 'active',
      );
      expect(markers[1]['latitude'], job(1).property.pin!.latitude);
    }
  });
  test('only assigned long-term requests enter Available, and the empty map stays usable', () {
    final jobs = [
      job(1, bookingType: 'long_term', dispatch: 'pending_admin'),
      job(2, bookingType: 'long_term', dispatch: 'assigned'),
      job(3),
    ];
    expect(
      contractorTabJobs(
        jobs,
        ContractorJobTab.available,
        true,
      ).map((job) => job.id),
      [3, 2],
    );
  });
  test(
    'tabs partition jobs and include legacy pending requests as normal offers',
    () {
      final jobs = [
        job(1),
        job(2, dispatch: 'assigned'),
        job(3, dispatch: 'pending_admin'),
        job(4, status: JobStatus.enRoute),
        job(5, status: JobStatus.completed),
        job(6, status: JobStatus.cancelled),
      ];
      expect(
        contractorTabJobs(
          jobs,
          ContractorJobTab.available,
          true,
        ).map((job) => job.id),
        [3, 2, 1],
      );
      expect(
        contractorTabJobs(
          jobs,
          ContractorJobTab.available,
          false,
        ).map((job) => job.id),
        [2],
      );
      expect(
        contractorTabJobs(jobs, ContractorJobTab.active, true).single.id,
        4,
      );
      expect(
        contractorTabJobs(jobs, ContractorJobTab.completed, true).single.id,
        5,
      );
      expect(
        contractorTabJobs(jobs, ContractorJobTab.cancelled, true).single.id,
        6,
      );
    },
  );

  for (final width in [360.0, 480.0]) {
    testWidgets(
      'cards, pins, overview and tabs stay synchronized at $width pixels',
      (tester) async {
        await tester.binding.setSurfaceSize(Size(width, 1100));
        addTearDown(() => tester.binding.setSurfaceSize(null));
        final jobs = [
          job(1),
          job(2),
          job(3, status: JobStatus.accepted),
          job(4, status: JobStatus.completed),
        ];
        int? opened;
        await tester.pumpWidget(
          MaterialApp(
            theme: ThemeData.dark(),
            home: Scaffold(
              body: SingleChildScrollView(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: ContractorJobsBrowser(
                    jobs: jobs,
                    available: true,
                    onAvailabilityChanged: (_) {},
                    onRefresh: () {},
                    onOpen: (job) => opened = job.id,
                    mapBuilder: (visible, selected, select) => Column(
                      children: [
                        Text(
                          'Map jobs: ${visible.map((job) => job.id).join(',')}',
                        ),
                        Text('Map selection: $selected'),
                        for (final job in visible)
                          TextButton(
                            key: Key('pin-${job.id}'),
                            onPressed: () => select(job.id),
                            child: Text('Pin ${job.id}'),
                          ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();
        expect(find.text('Map jobs: 2,1'), findsOneWidget);
        await tester.tap(find.byKey(const Key('job-card-2')));
        await tester.pumpAndSettle();
        expect(find.text('Map selection: 2'), findsOneWidget);
        final expanded = tester.widget<AnimatedContainer>(
          find.byKey(const Key('contractor-jobs-map')),
        );
        expect(expanded.constraints!.maxHeight, 380);
        await tester.tap(find.byKey(const Key('pin-1')));
        await tester.pumpAndSettle();
        expect(
          tester
              .widget<Semantics>(find.byKey(const Key('job-card-1')))
              .properties
              .selected,
          true,
        );
        expect(find.text('Map selection: 1'), findsOneWidget);
        await tester.ensureVisible(find.text('View job details'));
        await tester.tap(find.text('View job details'));
        expect(opened, 1);
        await tester.ensureVisible(find.text('Show job pins'));
        await tester.tap(find.text('Show job pins'));
        await tester.pumpAndSettle();
        expect(find.text('Map selection: null'), findsOneWidget);
        await tester.ensureVisible(find.text('Active (1)'));
        await tester.tap(find.text('Active (1)'));
        await tester.pumpAndSettle();
        expect(find.text('Map jobs: 3'), findsOneWidget);
        expect(find.byKey(const Key('job-card-1')), findsNothing);
        await tester.tap(find.text('Completed (1)'));
        await tester.pumpAndSettle();
        expect(find.text('Map jobs: 4'), findsOneWidget);
        final handle = find.byKey(const Key('job-sheet-handle'));
        final map = find.byKey(const Key('contractor-jobs-map'));
        await tester.ensureVisible(handle);
        final initialHeight = tester.getSize(map).height;
        await tester.drag(handle, const Offset(0, -110));
        await tester.pumpAndSettle();
        expect(tester.getSize(map).height, lessThan(initialHeight));
        expect(find.text('Map jobs: 4'), findsOneWidget);
        expect(tester.takeException(), isNull);
      },
    );
  }

  testWidgets('jobs without pins remain usable without invented coordinates', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(
            child: ContractorJobsBrowser(
              jobs: [job(1, pin: false)],
              available: true,
              onAvailabilityChanged: (_) {},
              onRefresh: () {},
              onOpen: (_) {},
              mapBuilder: (jobs, selected, select) {
                expect(jobs, isEmpty);
                return const Text('Map remains visible without job pins');
              },
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Map remains visible without job pins'), findsOneWidget);
    expect(find.byKey(const Key('job-card-1')), findsOneWidget);
  });
}
