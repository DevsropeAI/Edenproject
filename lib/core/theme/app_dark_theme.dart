import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart';

import 'app_colors.dart';
import 'app_spacing.dart';
import 'app_typography.dart';

abstract final class EdenDarkTheme {
  static final data = _build();
  static final mobileData = _buildMobile();
  static ThemeData forContext(BuildContext context) =>
      kIsWeb && MediaQuery.sizeOf(context).width >= 1100 ? data : mobileData;

  static ThemeData _buildMobile() {
    const mobileInk = Color(0xFF151B16);
    const mobileBackground = Color(0xFFF6F8F5);
    final type = data.textTheme
        .apply(
          fontFamily: TextStyle(fontFamily: 'NunitoSans').fontFamily,
          bodyColor: mobileInk,
          displayColor: mobileInk,
        )
        .copyWith(
          displayLarge: TextStyle(
            fontFamily: 'NunitoSans',
            fontSize: 28,
            fontWeight: FontWeight.w700,
            color: mobileInk,
          ),
          displayMedium: TextStyle(
            fontFamily: 'NunitoSans',
            fontSize: 26,
            fontWeight: FontWeight.w700,
            color: mobileInk,
          ),
          displaySmall: TextStyle(
            fontFamily: 'NunitoSans',
            fontSize: 24,
            fontWeight: FontWeight.w700,
            color: mobileInk,
          ),
          headlineSmall: TextStyle(
            fontFamily: 'NunitoSans',
            fontSize: 22,
            fontWeight: FontWeight.w700,
            color: mobileInk,
          ),
          titleSmall: TextStyle(
            fontFamily: 'NunitoSans',
            fontSize: 14,
            fontWeight: FontWeight.w600,
            color: mobileInk,
          ),
          labelMedium: TextStyle(
            fontFamily: 'NunitoSans',
            fontSize: 13,
            fontWeight: FontWeight.w500,
            color: mobileInk,
          ),
          labelSmall: TextStyle(
            fontFamily: 'NunitoSans',
            fontSize: 12,
            fontWeight: FontWeight.w500,
            color: mobileInk,
          ),
          headlineLarge: TextStyle(
            fontFamily: 'NunitoSans',
            fontSize: 26,
            fontWeight: FontWeight.w700,
            color: mobileInk,
            height: 1.2,
          ),
          headlineMedium: TextStyle(
            fontFamily: 'NunitoSans',
            fontSize: 24,
            fontWeight: FontWeight.w700,
            color: mobileInk,
            height: 1.2,
          ),
          titleLarge: TextStyle(
            fontFamily: 'NunitoSans',
            fontSize: 20,
            fontWeight: FontWeight.w700,
            color: mobileInk,
          ),
          titleMedium: TextStyle(
            fontFamily: 'NunitoSans',
            fontSize: 16,
            fontWeight: FontWeight.w600,
            color: mobileInk,
          ),
          bodyLarge: TextStyle(
            fontFamily: 'NunitoSans',
            fontSize: 15,
            color: mobileInk,
            height: 1.5,
          ),
          bodyMedium: TextStyle(
            fontFamily: 'NunitoSans',
            fontSize: 14,
            color: mobileInk,
            height: 1.45,
          ),
          bodySmall: TextStyle(
            fontFamily: 'NunitoSans',
            fontSize: 12,
            color: EdenDarkColors.secondary,
            height: 1.45,
          ),
          labelLarge: TextStyle(
            fontFamily: 'NunitoSans',
            fontSize: 14,
            fontWeight: FontWeight.w600,
            color: mobileInk,
          ),
        );
    final shape = RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(14),
    );
    return data.copyWith(
      textTheme: type,
      scaffoldBackgroundColor: mobileBackground,
      colorScheme: data.colorScheme.copyWith(
        primary: const Color(0xFF81D73F),
        secondary: const Color(0xFFF5B715),
        surface: Colors.white,
        onPrimary: mobileInk,
        onSecondary: mobileInk,
        onSurface: mobileInk,
      ),
      cardTheme: data.cardTheme.copyWith(
        color: Colors.white,
        elevation: 0,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
          side: const BorderSide(color: Color(0xFFE1E7DE)),
        ),
      ),
      appBarTheme: data.appBarTheme.copyWith(
        titleTextStyle: type.titleMedium,
        backgroundColor: EdenDarkColors.surface,
        surfaceTintColor: Colors.transparent,
      ),
      inputDecorationTheme: data.inputDecorationTheme.copyWith(
        labelStyle: type.bodyMedium,
        hintStyle: type.bodyMedium?.copyWith(color: EdenDarkColors.secondary),
        fillColor: const Color(0xFFF7F9F6),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: const BorderSide(color: EdenDarkColors.outline),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: const BorderSide(color: EdenDarkColors.outline),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: const BorderSide(color: EdenDarkColors.accentInk),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: data.filledButtonTheme.style?.copyWith(
          textStyle: WidgetStatePropertyAll(type.labelLarge),
          shape: WidgetStatePropertyAll(shape),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: data.outlinedButtonTheme.style?.copyWith(
          textStyle: WidgetStatePropertyAll(type.labelLarge),
          shape: WidgetStatePropertyAll(shape),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: data.textButtonTheme.style?.copyWith(
          textStyle: WidgetStatePropertyAll(type.labelLarge),
        ),
      ),
      chipTheme: data.chipTheme.copyWith(
        labelStyle: type.bodySmall?.copyWith(color: EdenDarkColors.text),
        side: const BorderSide(color: EdenDarkColors.outline),
        selectedColor: EdenDarkColors.accent.withValues(alpha: .2),
        showCheckmark: false,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
      ),
      navigationBarTheme: data.navigationBarTheme.copyWith(
        labelTextStyle: WidgetStatePropertyAll(type.bodySmall),
        height: 72,
        backgroundColor: EdenDarkColors.surface,
        surfaceTintColor: Colors.transparent,
        indicatorColor: EdenDarkColors.accent.withValues(alpha: .25),
        iconTheme: WidgetStateProperty.resolveWith(
          (states) => IconThemeData(
            color: states.contains(WidgetState.selected)
                ? EdenDarkColors.accentInk
                : EdenDarkColors.text,
          ),
        ),
      ),
      dialogTheme: data.dialogTheme.copyWith(
        titleTextStyle: type.titleLarge,
        contentTextStyle: type.bodyMedium,
      ),
      snackBarTheme: data.snackBarTheme.copyWith(
        contentTextStyle: type.bodyMedium,
      ),
    );
  }

  static ThemeData _build() {
    const colors = ColorScheme.light(
      primary: EdenDarkColors.accent,
      onPrimary: EdenDarkColors.onAccent,
      secondary: EdenDarkColors.highlight,
      onSecondary: EdenDarkColors.text,
      surface: EdenDarkColors.surface,
      onSurface: EdenDarkColors.text,
      error: EdenDarkColors.error,
    );

    final fontFamily = TextStyle(fontFamily: 'NunitoSans').fontFamily;

    final base = ThemeData(
      useMaterial3: true,
      colorScheme: colors,
      fontFamily: fontFamily,
      fontFamilyFallback: const ['NotoNastaliqUrdu'],
      textTheme: EdenTypography.textTheme,
      scaffoldBackgroundColor: EdenDarkColors.background,
    );

    OutlineInputBorder border(Color color) => OutlineInputBorder(
      borderRadius: BorderRadius.circular(EdenRadius.field),
      borderSide: BorderSide(color: color),
    );

    return base.copyWith(
      appBarTheme: AppBarTheme(
        backgroundColor: Colors.transparent,
        centerTitle: true,
        elevation: 0,
        titleTextStyle: TextStyle(
          fontFamily: 'NunitoSans',
          color: EdenDarkColors.text,
          fontSize: 22,
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: EdenDarkColors.glass,
        contentPadding: const EdgeInsets.all(EdenSpacing.screen),
        constraints: const BoxConstraints(minHeight: EdenSpacing.control),
        border: border(EdenDarkColors.strongGlass),
        enabledBorder: border(EdenDarkColors.strongGlass),
        focusedBorder: border(EdenDarkColors.accent),
        errorBorder: border(EdenDarkColors.error),
        focusedErrorBorder: border(EdenDarkColors.error),
        labelStyle: TextStyle(
          fontFamily: 'NunitoSans',
          color: EdenDarkColors.secondary,
        ),
        prefixIconColor: EdenDarkColors.secondary,
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: ButtonStyle(
          textStyle: WidgetStatePropertyAll(
            TextStyle(fontFamily: 'NunitoSans', fontSize: 18),
          ),
          minimumSize: const WidgetStatePropertyAll(
            Size(48, EdenSpacing.control),
          ),
          shape: const WidgetStatePropertyAll(StadiumBorder()),
          backgroundColor: WidgetStateProperty.resolveWith((states) {
            if (states.contains(WidgetState.disabled))
              return EdenDarkColors.strongGlass;
            if (states.contains(WidgetState.pressed))
              return EdenDarkColors.pressed;
            return EdenDarkColors.accent;
          }),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: EdenDarkColors.text,
          minimumSize: const Size(48, EdenSpacing.control),
          side: const BorderSide(color: EdenDarkColors.outline),
          shape: const StadiumBorder(),
          textStyle: TextStyle(fontFamily: 'NunitoSans', fontSize: 18),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          foregroundColor: EdenDarkColors.accentInk,
          minimumSize: const Size(48, EdenSpacing.target),
          textStyle: TextStyle(fontFamily: 'NunitoSans', fontSize: 16),
        ),
      ),
      snackBarTheme: SnackBarThemeData(
        backgroundColor: EdenDarkColors.surface,
        actionTextColor: EdenDarkColors.accentInk,
        contentTextStyle: TextStyle(
          fontFamily: 'NunitoSans',
          color: EdenDarkColors.text,
        ),
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(EdenRadius.field),
        ),
      ),
      dialogTheme: DialogThemeData(
        backgroundColor: EdenDarkColors.surface,
        titleTextStyle: TextStyle(
          fontFamily: 'NunitoSans',
          fontSize: 22,
          color: EdenDarkColors.text,
        ),
        contentTextStyle: TextStyle(
          fontFamily: 'NunitoSans',
          fontSize: 16,
          color: EdenDarkColors.text,
        ),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(EdenRadius.card),
          side: const BorderSide(color: EdenDarkColors.strongGlass),
        ),
      ),
      bottomSheetTheme: const BottomSheetThemeData(
        showDragHandle: true,
        backgroundColor: EdenDarkColors.surface,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(
            top: Radius.circular(EdenRadius.card),
          ),
        ),
      ),
      navigationBarTheme: NavigationBarThemeData(
        iconTheme: WidgetStateProperty.resolveWith(
          (states) => IconThemeData(
            color: states.contains(WidgetState.selected)
                ? EdenDarkColors.onAccent
                : EdenDarkColors.text,
          ),
        ),
        labelTextStyle: WidgetStatePropertyAll(
          TextStyle(
            fontFamily: 'NunitoSans',
            fontSize: 14,
            color: EdenDarkColors.text,
          ),
        ),
      ),
      textTheme: EdenTypography.textTheme,
    );
  }
}
