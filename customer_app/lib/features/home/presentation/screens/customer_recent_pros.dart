import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../auth/providers/auth_provider.dart'
    show activeAccountIdProvider;

final recentCustomerProsProvider =
    NotifierProvider<RecentCustomerPros, List<Map<String, dynamic>>>(
      RecentCustomerPros.new,
    );

class RecentCustomerPros extends Notifier<List<Map<String, dynamic>>> {
  @override
  List<Map<String, dynamic>> build() {
    ref.watch(activeAccountIdProvider);
    return [];
  }

  void remember(Map<String, dynamic> profile) {
    if (profile['slug'] == null) return;
    state = [
      profile,
      ...state.where((item) => item['slug'] != profile['slug']),
    ].take(10).toList();
  }
}
