import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:eden_frontend/core/theme/app_colors.dart';
import 'package:eden_frontend/core/theme/app_dark_theme.dart';
import 'package:eden_frontend/core/theme/app_theme.dart';

double contrast(Color a,Color b){
  final first=a.computeLuminance(),second=b.computeLuminance();
  return ((first>second?first:second)+.05)/((first<second?first:second)+.05);
}
void main(){
  TestWidgetsFlutterBinding.ensureInitialized();
  GoogleFonts.config.allowRuntimeFetching=false;
  testWidgets('bright button labels and notification links retain readable contrast in both theme entry points',(tester)async{
    for(final theme in [AppTheme.lightTheme,EdenDarkTheme.data]){
      expect(contrast(theme.colorScheme.primary,theme.colorScheme.onPrimary),greaterThanOrEqualTo(4.5));
      expect(contrast(theme.snackBarTheme.backgroundColor!,theme.snackBarTheme.actionTextColor!),greaterThanOrEqualTo(4.5));
      expect(contrast(theme.colorScheme.secondary,theme.colorScheme.onSecondary),greaterThanOrEqualTo(4.5));
    }
  });
  test('yellow highlights and green links remain readable on the white surfaces',(){
    expect(contrast(AppColors.highlight,AppColors.textPrimary),greaterThanOrEqualTo(4.5));
    expect(contrast(AppColors.surface,AppColors.primaryInk),greaterThanOrEqualTo(4.5));
  });
}
