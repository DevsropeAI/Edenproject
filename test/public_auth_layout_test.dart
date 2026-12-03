import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:eden_frontend/core/widgets/desktop_workspace.dart';
import 'package:eden_frontend/features/auth/domain/auth_state.dart';
import 'package:eden_frontend/features/auth/providers/auth_provider.dart';
import 'package:eden_frontend/features/auth/providers/account_options_provider.dart';
import 'package:eden_frontend/features/auth/presentation/screens/account_form_screen.dart';
import 'package:eden_frontend/features/home/marketplace.dart';
import 'package:eden_frontend/features/home/presentation/screens/marketplace_screens.dart';

class SignedOutAuth extends AuthNotifier{
  @override
  AuthState build()=>const AuthState.unauthenticated();
}
void main(){
  for(final width in [390.0,1440.0]){
    testWidgets('signed-out authentication pages never show workspace menus at $width',(tester)async{
      GoogleFonts.config.allowRuntimeFetching=false;
      await tester.binding.setSurfaceSize(Size(width,1000));
      addTearDown(()=>tester.binding.setSurfaceSize(null));
      final router=GoRouter(initialLocation:'/register/customer',routes:[
        for(final entry in {'/register/customer':AuthMode.customer,'/register/contractor':AuthMode.contractor,'/login':AuthMode.login,'/reset-password':AuthMode.reset}.entries)
          GoRoute(path:entry.key,builder:(_,_)=>AccountFormScreen(mode:entry.value)),
        GoRoute(path:'/layout-preview',builder:(_,_)=>const MarketPage(title:'Signed-out preview',dark:true,children:[Text('Public content')])),
      ]);
      addTearDown(router.dispose);
      await tester.pumpWidget(ProviderScope(overrides:[
        authProvider.overrideWith(SignedOutAuth.new),
        accountOptionsProvider.overrideWith((ref)async=><String,dynamic>{'phoneVerification':false}),
        serviceDetailsProvider.overrideWith((ref)async=>const <Map<String,dynamic>>[]),
      ],child:MaterialApp.router(routerConfig:router)));
      for(final path in ['/register/customer','/register/contractor','/login','/reset-password','/layout-preview']){
        router.go(path);await tester.pump();await tester.pump(const Duration(milliseconds:500));
        expect(find.byType(EdenDesktopWorkspace),findsNothing,reason:path);
        expect(find.text('Customer workspace'),findsNothing,reason:path);
        expect(find.text('Orders'),findsNothing,reason:path);
        expect(tester.takeException(),isNull,reason:path);
      }
      await tester.pumpWidget(const SizedBox());
    });
  }
}
