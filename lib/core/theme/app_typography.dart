import 'package:flutter/material.dart';

import 'app_colors.dart';

extension UppercaseText on String {
  String get upper => toUpperCase();
}

abstract final class EdenTypography {
  static const _bodyFont = 'NunitoSans';

  static TextTheme get textTheme => ThemeData.light().textTheme
      .apply(
        fontFamily: _bodyFont,
        fontFamilyFallback: const ['NotoNastaliqUrdu'],
      )
      .copyWith(
        displayLarge: TextStyle(
          fontFamily: 'NunitoSans',
          fontSize: 40,
          fontWeight: FontWeight.w700,
          color: AppColors.textPrimary,
        ),
        displayMedium: TextStyle(
          fontFamily: 'NunitoSans',
          fontSize: 32,
          fontWeight: FontWeight.w700,
          color: AppColors.textPrimary,
        ),
        displaySmall: TextStyle(
          fontFamily: 'NunitoSans',
          fontSize: 28,
          fontWeight: FontWeight.w700,
          color: AppColors.textPrimary,
        ),
        headlineLarge: TextStyle(
          fontFamily: 'NunitoSans',
          fontSize: 32,
          fontWeight: FontWeight.w700,
          color: AppColors.textPrimary,
        ),
        headlineMedium: TextStyle(
          fontFamily: 'NunitoSans',
          fontSize: 24,
          fontWeight: FontWeight.w600,
          color: AppColors.textPrimary,
        ),
        titleLarge: TextStyle(
          fontFamily: 'NunitoSans',
          fontSize: 22,
          fontWeight: FontWeight.w700,
          color: AppColors.textPrimary,
        ),
        titleMedium: TextStyle(
          fontFamily: 'NunitoSans',
          fontSize: 18,
          fontWeight: FontWeight.w600,
          color: AppColors.textPrimary,
        ),
        bodyLarge: TextStyle(
          fontFamily: 'NunitoSans',
          fontSize: 16,
          color: AppColors.textPrimary,
        ),
        bodyMedium: TextStyle(
          fontFamily: 'NunitoSans',
          fontSize: 14,
          color: AppColors.textPrimary,
        ),
        bodySmall: TextStyle(
          fontFamily: 'NunitoSans',
          fontSize: 13,
          color: AppColors.textSecondary,
        ),
        labelLarge: TextStyle(
          fontFamily: 'NunitoSans',
          fontSize: 15,
          color: AppColors.textPrimary,
        ),
      );

  static TextStyle get amount => TextStyle(
    fontFamily: 'NunitoSans',
    fontSize: 24,
    color: AppColors.textPrimary,
    fontFeatures: const [FontFeature.tabularFigures()],
  );
}
