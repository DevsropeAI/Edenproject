import 'package:flutter/material.dart';

class AppColors {
  static const Color primary = Color(0xFF81D73F);
  static const Color primaryDark = Color(0xFF72C431);
  static const Color primaryInk = Color(0xFF2B6418);
  static const Color highlight = Color(0xFFF5B715);
  static const Color secondary = Color(0xFF536153);
  static const Color background = Color(0xFFF5F7F4);
  static const Color surface = Colors.white;
  static const Color textPrimary = Color(0xFF101710);
  static const Color textSecondary = Color(0xFF536153);
  static const Color error = Color(0xFFB42336);
  static const Color border = Color(0xFFDCE5D9);
}

abstract final class EdenDarkColors {
  // Keep existing token names so screens/routes need no structural changes.
  static const background = AppColors.background;
  static const deep = Color(0xFFEDF2EA);
  static const surface = AppColors.surface;
  static const accent = AppColors.primary;
  static const pressed = AppColors.primaryDark;
  static const maroon = Color(0xFFDDEBD6);
  static const text = AppColors.textPrimary;
  static const onAccent = AppColors.textPrimary;
  static const accentInk = AppColors.primaryInk;
  static const highlight = AppColors.highlight;
  static const secondary = AppColors.textSecondary;
  static const disabled = Color(0xFF899486);
  static const glass = Color(0xFFF0F4EE);
  static const strongGlass = Color(0xFFE3EADD);
  static const glassTop = Colors.white;
  static const glassBottom = Color(0xFFFAFCF9);
  static const outline = AppColors.border;
  static const cardOutline = Color(0xFFCEDDC8);
  static const cardShadow = Color(0x0C173510);
  static const grain = Color(0x0581D73F);
  static const success = AppColors.primaryInk;
  static const warning = AppColors.highlight;
  static const error = AppColors.error;
}
