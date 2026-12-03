import 'package:eden_frontend/core/theme/app_dark_theme.dart';
import 'package:eden_frontend/features/home/marketplace.dart';
import 'package:eden_frontend/features/home/presentation/screens/marketplace_screens.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';

class ChatDesignBookings extends Bookings{
  int sends=0;
  @override
  List<Booking> build()=>[Booking(id:1,property:const Property(1,'Example home','Example Street','Standard',''),service:Service.lawn,date:DateTime(2026,12,7),total:null,notes:'',status:JobStatus.accepted,messages:[(contractor:true,text:'I am on my way.',image:null)])];
  @override
  Future<void> markMessagesRead(int id,int count)async{}
  @override
  Future<bool> change(int id,Booking Function(Booking) update)async{state=[update(state.single)];sends++;return true;}
}
void main(){
  for(final width in [360.0,480.0]){
    testWidgets('mobile chat keeps sending and reading usable above the keyboard at $width',(tester)async{
      GoogleFonts.config.allowRuntimeFetching=false;
      await tester.binding.setSurfaceSize(Size(width,900));
      addTearDown(()=>tester.binding.setSurfaceSize(null));
      final records=ChatDesignBookings();
      await tester.pumpWidget(ProviderScope(overrides:[bookingsProvider.overrideWith(()=>records)],child:MaterialApp(theme:EdenDarkTheme.mobileData,home:const ChatScreen(id:1,contractor:false))));
      await tester.pump();await tester.pump(const Duration(milliseconds:100));
      expect(find.text('I am on my way.'),findsOneWidget);
      tester.view.viewInsets=const FakeViewPadding(bottom:280);
      addTearDown(tester.view.resetViewInsets);
      await tester.pump();
      await tester.enterText(find.byType(TextField),'The side gate is open.');
      await tester.tap(find.byTooltip('Send'));await tester.pump();
      expect(records.sends,1);expect(find.text('The side gate is open.'),findsOneWidget);
      expect(tester.widget<TextField>(find.byType(TextField)).controller!.text,isEmpty);
      expect(tester.takeException(),isNull);
      await tester.pumpWidget(const SizedBox());
    });
  }
}
