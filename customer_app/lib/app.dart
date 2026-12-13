import 'dart:async';

import 'features/home/progress_alerts.dart';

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

class EdenApp extends ConsumerStatefulWidget {
  const EdenApp({super.key});
  @override
  ConsumerState<EdenApp> createState() => _EdenAppState();
}

class _EdenAppState extends ConsumerState<EdenApp> {
  final _messenger = GlobalKey<ScaffoldMessengerState>();
  final _progressAlerts = CustomerProgressAlerts();

  @override
  Widget build(BuildContext context) {
    final customerId = ref
        .watch(authProvider)
        .maybeWhen(
          authenticated: (user) => user.role == 'customer' ? user.id : null,
          orElse: () => null,
        );
    _progressAlerts.setAccount(customerId);
    if (customerId != null) {
      ref.listen(bookingsProvider, (previous, next) {
        final updates = _progressAlerts.consume(next);
        if (!ref.read(demoSettingsProvider).notifications) return;
        if (updates.firstOrNull case final latest?) {
          _messenger.currentState?.clearSnackBars();
          _messenger.currentState?.showSnackBar(
            SnackBar(
              backgroundColor: AppColors.surface,
              content: Text(
                '${latest.booking.service.label} #${latest.booking.id} - ${orderNoticeText(latest.notice.status)}',
                style: const TextStyle(color: AppColors.textPrimary),
              ),
              action: SnackBarAction(
                label: 'View order',
                textColor: AppColors.primaryInk,
                onPressed: () {
                  _messenger.currentState?.hideCurrentSnackBar();
                  unawaited(
                    ref
                        .read(bookingsProvider.notifier)
                        .markUpdatesRead(
                          latest.booking.id,
                          latest.notice.version,
                        )
                        .catchError((_) {}),
                  );
                  ref
                      .read(appRouterProvider)
                      .push('/bookings/${latest.booking.id}');
                },
              ),
            ),
          );
        }
      });
    }
    ref.listen(marketplaceFeedbackProvider, (_, message) {
      if (message != null) {
        _messenger.currentState?.showSnackBar(SnackBar(content: Text(message)));
      }
    });
    final router = ref.watch(appRouterProvider);
    return LayoutBuilder(
      builder: (context, constraints) => MaterialApp.router(
        scaffoldMessengerKey: _messenger,
        title: 'Quality Copilot',
        theme: !kIsWeb || constraints.maxWidth < 1100
            ? EdenDarkTheme.mobileData
            : AppTheme.lightTheme,
        darkTheme: EdenDarkTheme.data,
        themeMode: ThemeMode.light,
        routerConfig: router,
        debugShowCheckedModeBanner: false,
      ),
    );
  }
}
