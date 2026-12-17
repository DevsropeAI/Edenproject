import 'package:flutter_test/flutter_test.dart';

import 'package:eden_frontend/features/home/presentation/screens/contractor_task_dates.dart';

void main() {
  test('independent deadlines prevent early overdue status', () {
    final task = <String, dynamic>{
      'status': 'scheduled',
      'workDate': '2026-12-17',
      'dueDate': '2026-12-19',
    };

    expect(contractorTaskOverdue(task, now: DateTime(2026, 12, 18)), isFalse);

    expect(contractorOverdueDays(task, now: DateTime(2026, 12, 19)), 0);

    expect(contractorOverdueDays(task, now: DateTime(2026, 12, 20)), 1);

    expect(contractorOverdueDays(task, now: DateTime(2026, 12, 21)), 2);

    expect(
      contractorTaskOverdue({
        ...task,
        'status': 'completed',
      }, now: DateTime(2026, 12, 21)),
      isFalse,
    );
  });

  test('project local date determines overdue day count', () {
    final task = <String, dynamic>{
      'status': 'in_progress',
      'workDate': '2026-12-17',
      'dueDate': '2026-12-19',
      'projectToday': '2026-12-21',
    };

    expect(contractorDeadlineLabel(task), 'Overdue by 2 days');
  });
}
