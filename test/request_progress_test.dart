import 'package:eden_frontend/features/home/marketplace.dart';
import 'package:eden_frontend/features/home/presentation/screens/request_progress.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  for (final status in [
    JobStatus.searching,
    JobStatus.accepted,
    JobStatus.enRoute,
    JobStatus.completed,
  ]) {
    testWidgets('full service timeline stays visible at ${status.name}', (
      tester,
    ) async {
      final booking = Booking(
        id: 1,
        property: Property(1, 'Example', 'Invented address', 'Standard', ''),
        service: Service.snow,
        date: DateTime(2026, 12, 9),
        status: status,
        total: null,
        notes: '',
        dispatchStatus: 'assigned',
      );
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: SingleChildScrollView(
              child: RequestProgress(booking: booking),
            ),
          ),
        ),
      );
      for (final label in [
        'Waiting for quotation',
        'Quotation approval',
        'Contractor assigned',
        'Contractor accepted',
        'Contractor is on the way',
        'Contractor arrived',
        'Work in progress',
        'Awaiting customer approval',
        'Completed',
      ]) {
        expect(find.text(label), findsWidgets);
      }
      expect(tester.takeException(), isNull);
    });
  }
}
