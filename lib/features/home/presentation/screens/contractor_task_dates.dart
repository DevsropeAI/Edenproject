import 'package:intl/intl.dart';

DateTime? contractorAssignedDay(Map<String, dynamic> task) {
  final workDate = task['workDate']?.toString() ?? '';

  if (RegExp(r'^\d{4}-\d{2}-\d{2}$').hasMatch(workDate)) {
    final parsed = DateTime.tryParse(workDate);

    if (parsed != null && DateFormat('yyyy-MM-dd').format(parsed) == workDate) {
      return DateTime(parsed.year, parsed.month, parsed.day);
    }
  }

  final legacy =
      DateTime.tryParse(task['startsAt']?.toString() ?? '')?.toLocal() ??
      DateTime.tryParse(task['endsAt']?.toString() ?? '')?.toLocal();

  if (legacy == null) return null;

  return DateTime(legacy.year, legacy.month, legacy.day);
}

DateTime contractorCalendarDay(DateTime value) {
  final local = value.toLocal();
  return DateTime(local.year, local.month, local.day);
}

String contractorTaskBucket(Map<String, dynamic> task, {DateTime? now}) {
  final status = task['status'];

  if (status == 'completed') return 'completed';
  if (status == 'cancelled') return 'cancelled';
  if (status == 'in_progress') return 'in_progress';

  final assigned = contractorAssignedDay(task);

  if (assigned == null) return 'scheduled';

  final today = contractorCalendarDay(now ?? DateTime.now());

  return assigned.isAfter(today) ? 'scheduled' : 'today';
}

bool contractorTaskOverdue(Map<String, dynamic> task, {DateTime? now}) {
  if (task['status'] == 'completed' || task['status'] == 'cancelled') {
    return false;
  }

  final current = now ?? DateTime.now();

  final deadline = DateTime.tryParse(task['endsAt']?.toString() ?? '');

  if (deadline != null) {
    return deadline.isBefore(current);
  }

  final assigned = contractorAssignedDay(task);

  return assigned != null && assigned.isBefore(contractorCalendarDay(current));
}

String contractorAssignedDateLabel(Map<String, dynamic> task) {
  final date = contractorAssignedDay(task);

  return date == null
      ? 'Date not assigned'
      : DateFormat('EEE, MMM d, yyyy').format(date);
}

String contractorTaskBucketLabel(String bucket) {
  switch (bucket) {
    case 'today':
      return "Today's tasks";
    case 'in_progress':
      return 'In progress';
    case 'completed':
      return 'Completed';
    case 'cancelled':
      return 'Cancelled';
    default:
      return 'Scheduled';
  }
}

bool contractorTaskOccursOn(Map<String, dynamic> task, DateTime day) {
  final selected = contractorCalendarDay(day);
  final next = DateTime(selected.year, selected.month, selected.day + 1);

  final start = DateTime.tryParse(task['startsAt']?.toString() ?? '')
      ?.toLocal();

  final end = DateTime.tryParse(task['endsAt']?.toString() ?? '')?.toLocal();

  if (start == null && end == null) {
    return contractorAssignedDay(task) == selected;
  }

  final first = start ?? end!;
  final last = end ?? start!;

  return first.isBefore(next) && !last.isBefore(selected);
}
