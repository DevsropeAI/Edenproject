import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart';

import 'features/home/marketplace.dart';
import 'features/home/presentation/screens/demo_settings_screen.dart';
import 'features/auth/providers/auth_provider.dart';
import 'features/auth/domain/auth_state.dart';
import 'core/theme/app_theme.dart';
import 'core/theme/app_dark_theme.dart';
import 'core/theme/app_colors.dart';
import 'core/router/app_router.dart';

class EdenApp extends ConsumerWidget {
  static final _messenger = GlobalKey<ScaffoldMessengerState>();
  const EdenApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final customer = ref
        .watch(authProvider)
        .maybeWhen(
          authenticated: (user) => user.role == 'customer',
          orElse: () => false,
        );
    if (customer) {
      ref.listen(bookingsProvider, (previous, next) {
        if (previous == null || !ref.read(demoSettingsProvider).notifications)
          return;
        final lastVersions = {
          for (final booking in previous)
            booking.id: booking.customerNotices.lastOrNull?.version ?? 0,
        };
        final updates = [
          for (final booking in next)
            if (lastVersions[booking.id] case final version?)
              for (final notice in booking.customerNotices)
                if (notice.version > version)
                  (booking: booking, notice: notice),
        ]..sort((a, b) => b.notice.at.compareTo(a.notice.at));
        if (updates.firstOrNull case final latest?) {
          _messenger.currentState?.showSnackBar(
            SnackBar(
              backgroundColor: AppColors.surface,
              content: Text(orderNoticeText(latest.notice.status),style:const TextStyle(color:AppColors.textPrimary)),
              action: SnackBarAction(
                label: 'View order',
                textColor: AppColors.primaryInk,
                onPressed: () => ref
                    .read(appRouterProvider)
                    .push('/bookings/${latest.booking.id}'),
              ),
            ),
          );
        }
      });
    }
    ref.listen(marketplaceFeedbackProvider, (_, message) {
      if (message != null)
        _messenger.currentState?.showSnackBar(SnackBar(content: Text(message)));
    });
    final router=ref.watch(appRouterProvider);
    return LayoutBuilder(builder:(context,constraints)=>MaterialApp.router(
      scaffoldMessengerKey: _messenger,
      title: 'Quality Copilot',
      theme: !kIsWeb||constraints.maxWidth<1100 ? EdenDarkTheme.mobileData : AppTheme.lightTheme,
      darkTheme: EdenDarkTheme.data,
      themeMode: ThemeMode.light,
      routerConfig: router,
      debugShowCheckedModeBanner: false,
    ));
  }
}
