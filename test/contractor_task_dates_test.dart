import 'package:eden_frontend/features/home/presentation/screens/contractor_task_dates.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  final task = <String, dynamic>{
    'id': 'task1',
    'title': 'Install cabinets',
    'status': 'scheduled',
    'workDate': '2026-12-18',
    'createdAt': '2026-12-17T10:00:00Z',
  };

  test('future assigned tasks are scheduled', () {
    expect(
      contractorTaskBucket(task, now: DateTime(2026, 12, 17, 23, 59)),
      'scheduled',
    );
  });

  test('assigned tasks move to Today at local midnight', () {
    expect(contractorTaskBucket(task, now: DateTime(2026, 12, 18)), 'today');

    expect(
      contractorTaskOverdue(task, now: DateTime(2026, 12, 18, 23, 59)),
      isFalse,
    );
  });

  test('unfinished earlier tasks remain visible and become overdue', () {
    final now = DateTime(2026, 12, 19);

    expect(contractorTaskBucket(task, now: now), 'today');
    expect(contractorTaskOverdue(task, now: now), isTrue);
  });

  test('workflow states take precedence over calendar categories', () {
    final now = DateTime(2026, 12, 19);

    for (final status in ['in_progress', 'completed', 'cancelled']) {
      final changed = {...task, 'status': status};

      expect(contractorTaskBucket(changed, now: now), status);

      if (status != 'in_progress') {
        expect(contractorTaskOverdue(changed, now: now), isFalse);
      }
    }
  });

  test('date-only tasks occur on precisely their assigned date', () {
    expect(contractorTaskOccursOn(task, DateTime(2026, 12, 18)), isTrue);

    expect(contractorTaskOccursOn(task, DateTime(2026, 12, 17)), isFalse);

    expect(contractorTaskOccursOn(task, DateTime(2026, 12, 19)), isFalse);
  });

  test('undated legacy tasks remain visible in Scheduled', () {
    final undated = <String, dynamic>{'status': 'scheduled'};

    expect(contractorTaskBucket(undated), 'scheduled');
    expect(contractorTaskOverdue(undated), isFalse);
  });

  test('legacy deadlines continue to detect overdue tasks', () {
    final legacy = <String, dynamic>{
      'status': 'scheduled',
      'startsAt': '2020-01-01T10:00:00Z',
      'endsAt': '2020-01-01T12:00:00Z',
    };

    expect(
      contractorTaskOverdue(legacy, now: DateTime.utc(2020, 1, 2)),
      isTrue,
    );
  });

  test('explicit assigned dates are not shifted by UTC conversion', () {
    final mixed = <String, dynamic>{
      ...task,
      'startsAt': '2026-12-17T23:00:00Z',
    };

    expect(contractorAssignedDay(mixed), DateTime(2026, 12, 18));
  });

  test('invalid dates do not silently roll into another month', () {
    expect(contractorAssignedDay({'workDate': '2026-02-30'}), isNull);
  });
}
