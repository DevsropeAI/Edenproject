import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:eden_frontend/features/home/marketplace.dart';
import 'package:eden_frontend/features/home/presentation/screens/admin_job_update.dart';
import 'package:eden_frontend/features/home/presentation/screens/contractor_jobs_browser.dart';

Booking updatedJob({
  JobStatus status = JobStatus.accepted,
  bool pending = true,
}) => Booking(
  id: 1,
  property: const Property(1, 'Example home', 'Example City', 'Standard', ''),
  service: Service.snow,
  date: DateTime(2026, 12, 3),
  total: null,
  notes: 'Current instructions',
  status: status,
  project: {
    'pricingMode': 'customer_budget',
    'estimatedBudgetCents': 10000,
    if (pending)
      'adminUpdate': {
        'id': 'example-revision',
        'status': 'pending',
        'number': 1,
        'patch': {
          'estimatedBudgetCents': 20000,
          'notes': 'Proposed instructions',
        },
      },
  },
);

class ReviewBookings extends Bookings {
  final decisions = <(int, String, String)>[];
  bool fail = false;
  @override
  List<Booking> build() => [updatedJob()];
  @override
  Future<bool> reviewAdminUpdate(
    int id,
    String revisionId,
    String decision,
  ) async {
    decisions.add((id, revisionId, decision));
    if (fail) return false;
    state = decision == 'reject' ? [] : [updatedJob(pending: false)];
    return true;
  }
}

Booking noticeJob(String revision, {bool unread = true, bool pending = false}) {
  final base = updatedJob(
    status: pending ? JobStatus.accepted : JobStatus.searching,
    pending: pending,
  );
  return base.update(
    project: {
      ...base.project,
      'adminUpdateNotice': {'id': revision, 'number': 1, 'unread': unread},
      if (pending) 'adminUpdate': {...base.pendingAdminUpdate!, 'id': revision},
    },
  );
}

class NoticeBookings extends Bookings {
  NoticeBookings(this.initial);
  final Booking initial;
  final reads = <String>[];
  bool fail = false;
  bool get unread => state.single.hasUnreadAdminUpdate;
  @override
  List<Booking> build() => [initial];
  void replace(Booking job) => state = [job];
  @override
  Future<void> markAdminUpdateRead(int id, String revisionId) async {
    reads.add(revisionId);
    if (fail) throw StateError('Example connection error');
    state = [
      for (final job in state)
        job.update(
          project: {
            ...job.project,
            'adminUpdateNotice': {
              ...(job.project['adminUpdateNotice'] as Map),
              'unread': false,
            },
          },
        ),
    ];
  }
}

void main() {
  testWidgets(
    'unaccepted updates highlight Available without asking for approval',
    (tester) async {
      await tester.binding.setSurfaceSize(const Size(360, 1000));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(
        MaterialApp(
          theme: ThemeData.dark(),
          home: Scaffold(
            body: SingleChildScrollView(
              child: ContractorJobsBrowser(
                jobs: [noticeJob('first')],
                available: true,
                onAvailabilityChanged: (_) {},
                onRefresh: () {},
                onOpen: (_) {},
                mapBuilder: (_, _, _) => const Text('Existing map'),
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('admin-job-updates-banner')), findsOneWidget);
      expect(find.text('Snow Removal #1 · View update'), findsOneWidget);
      expect(find.byTooltip('Job updated by admin'), findsOneWidget);
      expect(find.text('Review admin changes'), findsNothing);
      expect(tester.takeException(), isNull);
    },
  );
  for (final pending in [false, true]) {
    testWidgets(
      'viewing ${pending ? 'accepted' : 'available'} details clears highlight but preserves approval state',
      (tester) async {
        final records = NoticeBookings(noticeJob('first', pending: pending));
        await tester.pumpWidget(
          ProviderScope(
            overrides: [bookingsProvider.overrideWith(() => records)],
            child: MaterialApp(
              theme: ThemeData.dark(),
              home: Scaffold(
                body: Consumer(
                  builder: (_, ref, _) {
                    final job = ref.watch(bookingsProvider).single;
                    return ContractorAdminUpdateReader(
                      booking: job,
                      child: Column(
                        children: [
                          Text(
                            job.hasUnreadAdminUpdate
                                ? 'Unread update'
                                : 'Viewed update',
                          ),
                          if (job.hasPendingAdminUpdate)
                            const Text('Approval still required'),
                        ],
                      ),
                    );
                  },
                ),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();
        expect(records.reads, ['first']);
        expect(find.text('Viewed update'), findsOneWidget);
        if (pending) {
          expect(find.text('Approval still required'), findsOneWidget);
        }
        records.replace(noticeJob('second', pending: pending));
        await tester.pumpAndSettle();
        expect(records.reads, ['first', 'second']);
        expect(find.text('Viewed update'), findsOneWidget);
        expect(tester.takeException(), isNull);
      },
    );
  }
  testWidgets('failed read acknowledgements keep the update highlighted', (
    tester,
  ) async {
    final records = NoticeBookings(noticeJob('first'))..fail = true;
    await tester.pumpWidget(
      ProviderScope(
        overrides: [bookingsProvider.overrideWith(() => records)],
        child: MaterialApp(
          home: Scaffold(
            body: Consumer(
              builder: (_, ref, _) => ContractorAdminUpdateReader(
                booking: ref.watch(bookingsProvider).single,
                child: const Text('Details'),
              ),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(records.reads, ['first']);
    expect(records.unread, isTrue);
    records.fail = false;
    records.replace(noticeJob('first'));
    await tester.pumpAndSettle();
    expect(records.unread, isFalse);
  });
  test('only in-progress jobs with a pending update need review', () {
    expect(updatedJob().hasPendingAdminUpdate, isTrue);
    expect(updatedJob(pending: false).hasPendingAdminUpdate, isFalse);
    for (final status in [
      JobStatus.searching,
      JobStatus.completed,
      JobStatus.cancelled,
    ]) {
      expect(updatedJob(status: status).hasPendingAdminUpdate, isFalse);
    }
  });
  testWidgets(
    'contractor dashboard shows a review banner, active-tab indicator and job badge',
    (tester) async {
      await tester.binding.setSurfaceSize(const Size(360, 1000));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      int? opened;
      await tester.pumpWidget(
        MaterialApp(
          theme: ThemeData.dark(),
          home: Scaffold(
            body: SingleChildScrollView(
              child: ContractorJobsBrowser(
                jobs: [updatedJob()],
                available: true,
                onAvailabilityChanged: (_) {},
                onRefresh: () {},
                onOpen: (job) => opened = job.id,
                mapBuilder: (_, _, _) => const Text('Existing map'),
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('admin-job-updates-banner')), findsOneWidget);
      await tester.tap(find.text('Snow Removal #1 · Review update'));
      expect(opened, 1);
      await tester.ensureVisible(find.text('Active (1)'));
      await tester.tap(find.text('Active (1)'));
      await tester.pumpAndSettle();
      expect(find.byTooltip('Job updated by admin'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );
  for (final width in [360.0, 1200.0]) {
    for (final decision in ['approve', 'reject', 'failed']) {
      testWidgets(
        'contractor $decision review at $width preserves current details until a decision',
        (tester) async {
          GoogleFonts.config.allowRuntimeFetching = false;
          await tester.binding.setSurfaceSize(Size(width, 1000));
          addTearDown(() => tester.binding.setSurfaceSize(null));
          final records = ReviewBookings()..fail = decision == 'failed';
          final router = GoRouter(
            initialLocation: '/job-details/1',
            routes: [
              GoRoute(
                path: '/job-details/1',
                builder: (_, _) => Scaffold(
                  body: Consumer(
                    builder: (context, ref, _) => Column(
                      children: [
                        for (final booking in ref.watch(bookingsProvider))
                          AdminJobUpdateNotice(booking: booking),
                      ],
                    ),
                  ),
                ),
              ),
              GoRoute(
                path: '/contractor-home',
                builder: (_, _) =>
                    const Scaffold(body: Text('All jobs destination')),
              ),
            ],
          );
          addTearDown(router.dispose);
          await tester.pumpWidget(
            ProviderScope(
              overrides: [bookingsProvider.overrideWith(() => records)],
              child: MaterialApp.router(
                theme: ThemeData.dark(),
                routerConfig: router,
              ),
            ),
          );
          await tester.pumpAndSettle();
          await tester.tap(find.text('Review admin changes'));
          await tester.pumpAndSettle();
          expect(find.text('CAD 100.00'), findsOneWidget);
          expect(find.text('CAD 200.00'), findsOneWidget);
          expect(records.decisions, isEmpty);
          if (decision == 'reject') {
            await tester.tap(find.text('Reject and leave job'));
            await tester.pumpAndSettle();
            expect(records.decisions, isEmpty);
            await tester.tap(find.text('Reject and leave job').last);
            await tester.pumpAndSettle();
            expect(find.text('All jobs destination'), findsOneWidget);
          } else {
            await tester.tap(find.text('Approve changes'));
            await tester.pumpAndSettle();
            if (decision == 'failed') {
              expect(
                find.textContaining('Could not save your decision'),
                findsOneWidget,
              );
            } else {
              expect(find.text('Review admin changes'), findsNothing);
            }
          }
          expect(records.decisions.single, (
            1,
            'example-revision',
            decision == 'reject' ? 'reject' : 'approve',
          ));
          expect(tester.takeException(), isNull);
        },
      );
    }
  }
}
