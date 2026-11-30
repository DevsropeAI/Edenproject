import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:eden_frontend/features/auth/providers/account_options_provider.dart';
import 'package:eden_frontend/features/auth/providers/auth_provider.dart';
import 'package:eden_frontend/features/auth/domain/auth_state.dart';
import 'package:eden_frontend/features/home/presentation/screens/marketplace_screens.dart';
import 'package:eden_frontend/features/home/marketplace.dart';
import 'package:eden_frontend/features/home/presentation/screens/project_request_fields.dart';

class RequestProperties extends Properties{
  @override List<Property> build()=>[const Property(1,'Sample property','Sample City','Standard','')];
}
class RequestAuth extends AuthNotifier{
  @override AuthState build()=>const AuthState.unauthenticated();
}

void main() {
  testWidgets('budget booking screen never requests quotes or add-ons and fits narrow screens',(tester)async{
    GoogleFonts.config.allowRuntimeFetching=false;
    await tester.binding.setSurfaceSize(const Size(360,900));
    addTearDown(()=>tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(ProviderScope(overrides:[
      propertiesProvider.overrideWith(RequestProperties.new),authProvider.overrideWith(RequestAuth.new),
      serviceCatalogProvider.overrideWith((_)async=>{Service.snow:6500}),
      accountOptionsProvider.overrideWith((_)async=>{'pricing_mode':'customer_budget'}),
      quoteProvider.overrideWith((_,key)async=>throw StateError('Budget screen must not request a quote')),
      addOnsProvider.overrideWith((_)async=>throw StateError('Budget screen must not load pricing options')),
    ],child:const MaterialApp(home:BookingScreen(propertyId:1))));
    await tester.pump();await tester.pump(const Duration(milliseconds:500));
    expect(find.text('Instant quote'),findsNothing);expect(find.text('Continue to checkout'),findsNothing);expect(find.text('Promo code'),findsNothing);
    await tester.ensureVisible(find.text('Submit request'));await tester.pump();
    expect(find.text('Submit request'),findsOneWidget);expect(tester.takeException(),isNull);
    await tester.pumpWidget(const SizedBox());
  });
  test('budget money remains separate from the calculated total and survives local updates', () {
    final booking = Booking.fromJson({
      'id': 1,
      'property': {
        'id': 1,
        'name': 'Example',
        'address': 'Sample city',
        'size': 'Standard',
        'type': 'House',
        'notes': '',
        'photo': null,
      },
      'service': 'snow',
      'date': '2026-12-01T12:00:00Z',
      'total': null,
      'pricingMode': 'customer_budget',
      'estimatedBudgetCents': 12345,
      'notes': '',
      'messages': [],
      'status': 'searching',
    });
    expect(booking.total, isNull);
    expect(booking.amountLabel, 'Customer budget: CAD 123.45');
    expect(
      booking
          .update(status: JobStatus.accepted)
          .project['estimatedBudgetCents'],
      12345,
    );
    final legacy = Booking(
      id: 2,
      property: booking.property,
      service: Service.snow,
      date: booking.date,
      total: 90.4,
      notes: '',
    );
    expect(legacy.amountLabel, 'CAD 90.40');
  });
  testWidgets(
    'request fields prefill contacts but never suggest a budget; required answers validate',
    (tester) async {
      var draft = ProjectRequestDraft(
        name: 'Sample Customer',
        phone: '+1 202-555-0147',
      );
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: SingleChildScrollView(
              child: ProjectRequestFields(draft: draft),
            ),
          ),
        ),
      );
      expect(find.text('Sample Customer'), findsOneWidget);
      expect(draft.fields['budget']!.text, isEmpty);
      expect(draft.validate(), isFalse);
      await tester.pumpWidget(const SizedBox());
      draft.dispose();
      draft=ProjectRequestDraft(initial:{'contactName':'Sample Customer','contactPhone':'+1 202-555-0147','projectType':'Other','projectTypeOther':'Sample project','purpose':'Sample purpose','projectServices':['Installation'],'projectStatus':'Ready to hire','startTimeframe':'Within a week','estimatedBudgetCents':12345});
      await tester.pumpWidget(MaterialApp(home:Scaffold(body:SingleChildScrollView(child:ProjectRequestFields(draft:draft)))));
      expect(draft.validate(), isTrue);
      expect(draft.value['estimatedBudgetCents'], 12345);
      draft.fields['contactPhone']!.text = '123';
      expect(draft.validate(), isFalse);
      draft.fields['contactPhone']!.text = '+1 202-555-0147';
      draft.fields['budget']!.text = '1.234';
      expect(draft.validate(), isFalse);
      await tester.pumpWidget(const SizedBox());
      draft.dispose();
    },
  );
}
