import 'package:eden_frontend/features/home/marketplace.dart';
import 'package:eden_frontend/features/home/progress_alerts.dart';
import 'package:flutter_test/flutter_test.dart';

Booking snapshot(List<OrderNotice> notices, {int read = 0, int id = 1}) =>
    Booking(
      id: id,
      property: Property(1, 'Example', 'Invented address', 'Standard', ''),
      service: Service.snow,
      date: DateTime(2026, 12, 9),
      total: null,
      notes: '',
      customerNotices: notices,
      customerNoticeReadVersion: read,
    );
OrderNotice notice(JobStatus status, int version) =>
    (status: status, version: version, at: DateTime(2026, 12, 9, 12, version));

void main() {
  test('accepted, on the way and arrived notify once despite repeated or stale refreshes', () {
    final alerts = CustomerProgressAlerts()..setAccount('customer-a');
    expect(alerts.consume([snapshot([])]), isEmpty);
    final accepted = notice(JobStatus.accepted, 1),
        onWay = notice(JobStatus.enRoute, 2),
        arrived = notice(JobStatus.arrived, 3);
    expect(
      alerts
          .consume([
            snapshot([accepted]),
          ])
          .single
          .notice
          .status,
      JobStatus.accepted,
    );
    expect(
      alerts.consume([
        snapshot([accepted], read: 1),
      ]),
      isEmpty,
    );
    expect(alerts.consume([]), isEmpty);
    expect(
      alerts.consume([
        snapshot([accepted]),
      ]),
      isEmpty,
    );
    expect(
      alerts
          .consume([
            snapshot([accepted, onWay], read: 1),
          ])
          .single
          .notice
          .status,
      JobStatus.enRoute,
    );
    expect(
      alerts.consume([
        snapshot([accepted]),
      ]),
      isEmpty,
    );
    expect(
      alerts
          .consume([
            snapshot([accepted, onWay, arrived], read: 1),
          ])
          .single
          .notice
          .status,
      JobStatus.arrived,
    );
    expect(
      alerts.consume([
        snapshot([accepted, onWay, arrived], read: 3),
      ]),
      isEmpty,
    );
  });
  test('history is not replayed on login and a newly appearing booking still notifies', () {
    final alerts = CustomerProgressAlerts()..setAccount('customer-a');
    final old = notice(JobStatus.accepted, 4);
    expect(
      alerts.consume([
        snapshot([old]),
      ]),
      isEmpty,
    );
    expect(
      alerts
          .consume([
            snapshot([old]),
            snapshot([notice(JobStatus.enRoute, 5)], id: 2),
          ])
          .single
          .booking
          .id,
      2,
    );
    alerts.setAccount('customer-b');
    expect(
      alerts.consume([
        snapshot([old]),
      ]),
      isEmpty,
    );
    expect(
      alerts
          .consume([
            snapshot([old, notice(JobStatus.arrived, 6)]),
          ])
          .single
          .notice
          .status,
      JobStatus.arrived,
    );
  });
  test(
    'read notices are suppressed and the latest of several updates comes first',
    () {
      final alerts = CustomerProgressAlerts()..setAccount('customer-a');
      alerts.consume([snapshot([])]);
      final updates = alerts.consume([
        snapshot([
          notice(JobStatus.accepted, 1),
          notice(JobStatus.enRoute, 2),
          notice(JobStatus.arrived, 3),
        ], read: 1),
      ]);
      expect(updates.map((entry) => entry.notice.status), [
        JobStatus.arrived,
        JobStatus.enRoute,
      ]);
      expect(
        alerts.consume([
          snapshot([notice(JobStatus.arrived, 3)]),
        ]),
        isEmpty,
      );
    },
  );
}
