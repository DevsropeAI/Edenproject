import 'package:eden_frontend/features/home/marketplace.dart';
import 'package:eden_frontend/features/home/presentation/screens/customer_quotation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

Booking request() => Booking(
  id: 1, property: Property(1, 'Example home', 'Example Street', 'Standard', ''),
  service: Service.snow, date: DateTime(2026,12,8), total: null, notes: 'Original',
  project: {'notes':'Original','pricingMode':'customer_budget','estimatedBudgetCents':10000,
    'customerQuotation': {'id':'revision-1','number':1,'status':'pending','budgetCents':20000,'note':'Please review',
      'patch':{'notes':'Proposed instructions','estimatedBudgetCents':20000}}},
);

class QuotationBookings extends Bookings {
  @override
  List<Booking> build() => [request()];
  @override
  Future<bool> reviewQuotation(int id,String revisionId,String decision) async {
    if(id!=1||revisionId!='revision-1')return false;
    final booking=state.single;
    state=[booking.update(project:{...booking.project,'customerQuotation':{
      ...(booking.project['customerQuotation'] as Map), 'status':decision=='approve'?'approved':'rejected'}})];
    return true;
  }
}
void main() {
  for(final width in [360.0,1200.0]) {
    for(final decision in ['Approve','Reject']) {
      testWidgets('customer can $decision a quotation at $width pixels', (tester) async {
        await tester.binding.setSurfaceSize(Size(width,900));
        addTearDown(()=>tester.binding.setSurfaceSize(null));
        await tester.pumpWidget(ProviderScope(overrides:[bookingsProvider.overrideWith(QuotationBookings.new)],
          child:MaterialApp(home:Scaffold(body:SingleChildScrollView(child:Consumer(builder:(context,ref,_)=>CustomerQuotationCard(booking:ref.watch(bookingsProvider).single)))))));
        await tester.pump();
        expect(find.text('Proposed budget: CAD 200.00'),findsOneWidget);
        expect(find.textContaining('Proposed instructions'),findsOneWidget);
        final button=find.text('$decision quotation');
        await tester.ensureVisible(button);
        await tester.tap(button);
        await tester.pumpAndSettle();
        expect(find.textContaining(decision=='Approve'?'· approved':'· rejected'),findsOneWidget);
        expect(find.text('Approve quotation'),findsNothing);
        expect(tester.takeException(),isNull);
      });
    }
  }
}
