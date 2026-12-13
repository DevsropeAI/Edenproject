import 'marketplace.dart';

/// Keeps a high-water mark independently of polling snapshots, read receipts,
/// and temporary empty lists. Initial history belongs in the inbox, not toasts.
class CustomerProgressAlerts {
  String? _account;
  bool _initialized = false;
  final _seen = <int, int>{};
  void setAccount(String? account) {
    if (account == _account) return;
    _account = account;
    _initialized = false;
    _seen.clear();
  }

  List<({Booking booking, OrderNotice notice})> consume(
    List<Booking> bookings,
  ) {
    final updates = <({Booking booking, OrderNotice notice})>[];
    for (final booking in bookings) {
      final previous = _seen[booking.id] ?? 0;
      if (_initialized) {
        for (final notice in booking.customerNotices) {
          if (notice.version > previous &&
              notice.version > booking.customerNoticeReadVersion) {
            updates.add((booking: booking, notice: notice));
          }
        }
      }
      final latest = booking.latestCustomerNoticeVersion;
      if (latest > previous) _seen[booking.id] = latest;
    }
    _initialized = true;
    updates.sort((a, b) {
      final time = b.notice.at.compareTo(a.notice.at);
      return time != 0 ? time : b.notice.version.compareTo(a.notice.version);
    });
    return updates;
  }
}
