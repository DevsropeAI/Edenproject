import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/network/api_client.dart';

String _text(dynamic value) => value?.toString().trim() ?? '';

class QcProfileReviews extends StatelessWidget {
  const QcProfileReviews({
    super.key,
    required this.slug,
    required this.businessName,
    required this.reviews,
    required this.isOwner,
  });

  final String slug;
  final String businessName;
  final List<Map> reviews;
  final bool isOwner;

  Widget stars(num rating) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: List.generate(
        5,
        (index) => Icon(
          index < rating ? Icons.star : Icons.star_border,
          size: 16,
          color: const Color(0xFFB38B39),
        ),
      ),
    );
  }

  Future<void> writeReview(BuildContext context) async {
    final submitted = await showDialog<bool>(
      context: context,
      barrierDismissible: false,
      builder: (_) => _ReviewDialog(slug: slug, businessName: businessName),
    );

    if (submitted == true && context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Your review has been submitted for approval.'),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (!isOwner && slug.isNotEmpty)
          SizedBox(
            width: double.infinity,
            height: 42,
            child: OutlinedButton(
              style: OutlinedButton.styleFrom(
                foregroundColor: Colors.black,
                side: const BorderSide(color: Colors.black),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(3),
                ),
              ),
              onPressed: () => writeReview(context),
              child: const Text(
                'Write a Review',
                style: TextStyle(fontSize: 15, fontWeight: FontWeight.w500),
              ),
            ),
          ),
        if (reviews.isEmpty)
          const Padding(
            padding: EdgeInsets.symmetric(vertical: 16),
            child: Text(
              'No published reviews yet.',
              style: TextStyle(fontSize: 14, color: Colors.black54),
            ),
          ),
        for (final review in reviews)
          Container(
            width: double.infinity,
            padding: const EdgeInsets.symmetric(vertical: 18),
            decoration: const BoxDecoration(
              border: Border(bottom: BorderSide(color: Color(0xFFE5E5E5))),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.center,
                  children: [
                    CircleAvatar(
                      radius: 21,
                      backgroundColor: const Color(0xFFECEFED),
                      foregroundColor: Colors.black54,
                      child: Text(
                        _text(review['reviewerName']).isEmpty
                            ? '?'
                            : _text(review['reviewerName'])
                                  .substring(0, 1)
                                  .toUpperCase(),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Text(
                        _text(review['reviewerName']).isEmpty
                            ? 'Customer'
                            : _text(review['reviewerName']),
                        style: const TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                    if (review['rating'] is num) stars(review['rating'] as num),
                  ],
                ),
                if (_text(review['completionDate']).isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: 10),
                    child: Text(
                      _text(review['completionDate']),
                      style: const TextStyle(
                        fontSize: 12,
                        color: Colors.black54,
                      ),
                    ),
                  ),
                const SizedBox(height: 12),
                Text(
                  _text(review['message']),
                  style: const TextStyle(fontSize: 15, height: 1.5),
                ),
                if (_text(review['businessReply']).isNotEmpty)
                  Container(
                    width: double.infinity,
                    margin: const EdgeInsets.only(top: 12),
                    padding: const EdgeInsets.all(12),
                    color: const Color(0xFFF5F5F5),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Response from $businessName',
                          style: const TextStyle(fontWeight: FontWeight.w600),
                        ),
                        const SizedBox(height: 6),
                        Text(
                          _text(review['businessReply']),
                          style: const TextStyle(fontSize: 14, height: 1.5),
                        ),
                      ],
                    ),
                  ),
              ],
            ),
          ),
      ],
    );
  }
}

class _ReviewDialog extends ConsumerStatefulWidget {
  const _ReviewDialog({required this.slug, required this.businessName});

  final String slug;
  final String businessName;

  @override
  ConsumerState<_ReviewDialog> createState() => _ReviewDialogState();
}

class _ReviewDialogState extends ConsumerState<_ReviewDialog> {
  final _form = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _message = TextEditingController();

  DateTime? _completionDate;

  Future<void> selectCompletionDate() async {
    final now = DateTime.now();

    final selected = await showDatePicker(
      context: context,
      initialDate: _completionDate ?? now,
      firstDate: DateTime(1900),
      lastDate: now,
    );

    if (selected != null && mounted) {
      setState(() => _completionDate = selected);
    }
  }

  int _rating = 0;
  bool _sending = false;
  String? _error;

  Future<void> submit() async {
    if (_sending) return;
    if (!_form.currentState!.validate()) return;

    if (_rating < 1) {
      setState(() => _error = 'Please select a star rating.');
      return;
    }

    setState(() {
      _sending = true;
      _error = null;
    });

    try {
      final response = await ref
          .read(apiClientProvider)
          .post(
            '/public-contractors/${Uri.encodeComponent(widget.slug)}/reviews',
            data: {
              'name': _name.text.trim(),
              'email': _email.text.trim(),
              'rating': _rating,
              if (_completionDate != null)
                'completionDate': _completionDate!.toIso8601String().substring(
                  0,
                  10,
                ),

              'message': _message.text.trim(),
            },
          );

      if (response.data is! Map || response.data['success'] != true) {
        throw StateError('Review submission not confirmed');
      }

      if (mounted) Navigator.of(context).pop(true);
    } catch (_) {
      if (mounted) {
        setState(() {
          _sending = false;
          _error = 'Unable to submit your review. Please try again.';
        });
      }
    }
  }

  Widget field(
    TextEditingController controller,
    String label,
    int limit, {
    int lines = 1,
    TextInputType? keyboard,
  }) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 14),
      child: TextFormField(
        controller: controller,
        enabled: !_sending,
        maxLength: limit,
        maxLines: lines,
        keyboardType: keyboard,
        decoration: InputDecoration(
          labelText: label,
          border: const OutlineInputBorder(),
          counterText: '',
        ),
        validator: (value) {
          final text = value?.trim() ?? '';
          if (text.isEmpty) return 'Required';
          if (label == 'Email' &&
              (!text.contains('@') || !text.contains('.'))) {
            return 'Enter a valid email';
          }
          return null;
        },
      ),
    );
  }

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _message.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: !_sending,
      child: AlertDialog(
        backgroundColor: Colors.white,
        title: Text(
          'Review ${widget.businessName}',
          style: const TextStyle(fontSize: 19),
        ),
        content: SizedBox(
          width: 440,
          child: SingleChildScrollView(
            child: Form(
              key: _form,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Text('Your rating'),
                  Wrap(
                    children: List.generate(
                      5,
                      (index) => IconButton(
                        tooltip: '${index + 1} stars',
                        onPressed: _sending
                            ? null
                            : () {
                                setState(() {
                                  _rating = index + 1;
                                  _error = null;
                                });
                              },
                        icon: Icon(
                          index < _rating ? Icons.star : Icons.star_border,
                          color: const Color(0xFFB38B39),
                          size: 28,
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  field(_name, 'Name', 120),
                  field(
                    _email,
                    'Email',
                    254,
                    keyboard: TextInputType.emailAddress,
                  ),

                  OutlinedButton.icon(
                    onPressed: _sending ? null : selectCompletionDate,
                    icon: const Icon(Icons.calendar_today_outlined, size: 18),
                    label: Text(
                      _completionDate == null
                          ? 'Completion date (optional)'
                          : _completionDate!.toIso8601String().substring(0, 10),
                    ),
                  ),
                  if (_completionDate != null)
                    TextButton(
                      onPressed: _sending
                          ? null
                          : () {
                              setState(() => _completionDate = null);
                            },
                      child: const Text('Clear date'),
                    ),
                  const SizedBox(height: 12),
                  field(_message, 'Your experience', 3000, lines: 5),
                  const Text(
                    'Your review will be visible after approval.',
                    style: TextStyle(fontSize: 12, color: Colors.black54),
                  ),
                  if (_error != null)
                    Padding(
                      padding: const EdgeInsets.only(top: 10),
                      child: Text(
                        _error!,
                        style: const TextStyle(color: Colors.red),
                      ),
                    ),
                ],
              ),
            ),
          ),
        ),
        actions: [
          TextButton(
            onPressed: _sending ? null : () => Navigator.of(context).pop(),
            child: const Text('Cancel'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: Colors.black,
              foregroundColor: Colors.white,
            ),
            onPressed: _sending ? null : submit,
            child: Text(_sending ? 'Submitting...' : 'Submit Review'),
          ),
        ],
      ),
    );
  }
}
