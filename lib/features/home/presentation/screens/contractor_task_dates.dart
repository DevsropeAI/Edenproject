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

DateTime? _dateOnly(dynamic value) {
  final text = value?.toString() ?? '';

  if (!RegExp(r'^\d{4}-\d{2}-\d{2}$').hasMatch(text)) {
    return null;
  }

  final date = DateTime.tryParse(text);

  if (date == null || DateFormat('yyyy-MM-dd').format(date) != text) {
    return null;
  }

  return DateTime(date.year, date.month, date.day);
}

DateTime? contractorDueDay(Map<String, dynamic> task) =>
    _dateOnly(task['dueDate']);

DateTime _taskToday(Map<String, dynamic> task, DateTime? now) {
  if (now == null && contractorDueDay(task) != null) {
    final projectToday = _dateOnly(task['projectToday']);

    if (projectToday != null) return projectToday;
  }

  return contractorCalendarDay(now ?? DateTime.now());
}

int contractorOverdueDays(Map<String, dynamic> task, {DateTime? now}) {
  if (task['status'] == 'completed' || task['status'] == 'cancelled') {
    return 0;
  }

  final due = contractorDueDay(task);

  if (due == null) return 0;

  final today = _taskToday(task, now);

  final days = DateTime.utc(
    today.year,
    today.month,
    today.day,
  ).difference(DateTime.utc(due.year, due.month, due.day)).inDays;

  return days > 0 ? days : 0;
}

String contractorDueDateLabel(Map<String, dynamic> task) {
  final due = contractorDueDay(task);

  return due == null
      ? 'No deadline'
      : DateFormat('EEE, MMM d, yyyy').format(due);
}

String contractorDeadlineLabel(Map<String, dynamic> task) {
  final days = contractorOverdueDays(task);

  if (days > 0) {
    return 'Overdue by $days ${days == 1 ? 'day' : 'days'}';
  }

  if (task['status'] != 'completed' &&
      task['status'] != 'cancelled' &&
      contractorDueDay(task) == _taskToday(task, null)) {
    return 'Due today';
  }

  return 'Due date';
}

String contractorTaskBucket(Map<String, dynamic> task, {DateTime? now}) {
  final status = task['status'];

  if (status == 'completed') return 'completed';
  if (status == 'cancelled') return 'cancelled';
  if (status == 'in_progress') return 'in_progress';

  final assigned = contractorAssignedDay(task);

  if (assigned == null) return 'scheduled';

  final today = _taskToday(task, now);

  return assigned.isAfter(today) ? 'scheduled' : 'today';
}

bool contractorTaskOverdue(Map<String, dynamic> task, {DateTime? now}) {
  if (task['status'] == 'completed' || task['status'] == 'cancelled') {
    return false;
  }

  if (contractorDueDay(task) != null) {
    return contractorOverdueDays(task, now: now) > 0;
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
    case 'overdue':
      return 'Overdue';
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
