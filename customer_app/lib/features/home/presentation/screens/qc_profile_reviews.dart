import 'package:dio/dio.dart';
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
          color: const Color(0xFFF5B82E),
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
            height: 46,
            child: OutlinedButton(
              style: OutlinedButton.styleFrom(
                foregroundColor: Colors.black,
                backgroundColor: const Color(0xfff7f7f7),
                side: const BorderSide(color: Colors.black),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(3),
                ),
              ),
              onPressed: () => writeReview(context),
              child: const Text(
                'Write a Review',
                style: TextStyle(fontSize: 16, fontWeight: FontWeight.w500),
              ),
            ),
          ),
        if (reviews.isEmpty)
          const Padding(
            padding: EdgeInsets.symmetric(vertical: 16),
            child: Text(
              'No published reviews yet.',
              style: TextStyle(fontSize: 16, color: Colors.black54),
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
                      radius: 20,
                      backgroundColor: const Color(0xFFD88943),
                      foregroundColor: Colors.white,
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
                          fontSize: 16,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                    if (review['rating'] is num) stars(review['rating'] as num),
                  ],
                ),
                if (_text(review['createdAt']).isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: 10),
                    child: Text(
                      _text(review['createdAt']),
                      style: const TextStyle(
                        fontSize: 12,
                        color: Colors.black54,
                      ),
                    ),
                  ),
                const SizedBox(height: 12),
                _QcExpandableReview(text: _text(review['message'])),
                if (_text(review['id']).isNotEmpty)
                  _QcReviewLike(
                    key: ValueKey(slug + _text(review['id'])),
                    slug: slug,
                    reviewId: _text(review['id']),
                    initialCount: int.tryParse(_text(review['likeCount'])) ?? 0,
                  ),
                if (_text(review['businessReply']).isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: 20),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        CircleAvatar(
                          radius: 20,
                          backgroundColor: const Color(0xffeeeeee),
                          foregroundImage: slug.isNotEmpty
                              ? NetworkImage(
                                  const String.fromEnvironment(
                                        'EDEN_WEBSITE_URL',
                                        defaultValue:
                                            'https://qualitycopilot.ca',
                                      ) +
                                      '/' +
                                      Uri.encodeComponent(slug) +
                                      '/logo',
                                )
                              : null,
                          onForegroundImageError: slug.isNotEmpty
                              ? (error, stackTrace) {}
                              : null,
                          child: Text(
                            businessName.isEmpty
                                ? '?'
                                : businessName.substring(0, 1).toUpperCase(),
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'Comment from $businessName:',
                                style: const TextStyle(
                                  fontSize: 16,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                              const SizedBox(height: 6),
                              _QcExpandableReview(
                                text: _text(review['businessReply']),
                              ),
                            ],
                          ),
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

class _QcExpandableReview extends StatefulWidget {
  const _QcExpandableReview({required this.text});
  final String text;

  @override
  State<_QcExpandableReview> createState() => _QcExpandableReviewState();
}

class _QcExpandableReviewState extends State<_QcExpandableReview> {
  bool expanded = false;

  @override
  Widget build(BuildContext context) {
    const style = TextStyle(
      fontSize: 16,
      height: 1.45,
      color: Color(0xff222222),
    );

    return LayoutBuilder(
      builder: (context, constraints) {
        final painter = TextPainter(
          text: TextSpan(text: widget.text, style: style),
          textDirection: Directionality.of(context),
          textScaler: MediaQuery.textScalerOf(context),
          maxLines: 3,
        )..layout(maxWidth: constraints.maxWidth);

        final overflow = painter.didExceedMaxLines;
        painter.dispose();

        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              widget.text,
              style: style,
              maxLines: expanded ? null : 3,
              overflow: expanded ? TextOverflow.visible : TextOverflow.ellipsis,
            ),
            if (overflow)
              InkWell(
                onTap: () => setState(() => expanded = !expanded),
                child: Padding(
                  padding: const EdgeInsets.symmetric(vertical: 6),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        expanded ? 'Read Less' : 'Read More',
                        style: const TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      Icon(
                        expanded
                            ? Icons.keyboard_arrow_up
                            : Icons.keyboard_arrow_down,
                        size: 18,
                      ),
                    ],
                  ),
                ),
              ),
          ],
        );
      },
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
    } catch (error) {
      var message = 'Unable to submit your review. Please try again.';

      if (error is DioException) {
        final status = error.response?.statusCode;

        if (status == 401) {
          message = 'Unable to submit your review. Please try again.';
        } else if (status == 403) {
          message = 'Only eligible customer accounts can submit reviews.';
        } else if (status == 429) {
          message = 'Too many submissions. Please try again later.';
        }
      }

      if (mounted) {
        setState(() {
          _sending = false;
          _error = message;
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
                          Icons.star_rounded,
                          color: index < _rating
                              ? const Color(0xFFFFBF24)
                              : const Color(0xFFD5D5D5),
                          size: 38,
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  const Text(
                    'Your review will use your customer account name.',
                    style: TextStyle(fontSize: 13, color: Colors.black54),
                  ),
                  const SizedBox(height: 12),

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
                  field(_name, 'Your name', 120),
              field(_email, 'Email address', 254),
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

class _QcReviewLike extends ConsumerStatefulWidget {
  const _QcReviewLike({
    super.key,
    required this.slug,
    required this.reviewId,
    required this.initialCount,
  });

  final String slug;
  final String reviewId;
  final int initialCount;

  @override
  ConsumerState<_QcReviewLike> createState() => _QcReviewLikeState();
}

class _QcReviewLikeState extends ConsumerState<_QcReviewLike> {
  late int count;
  bool liked = false;
  bool busy = false;

  String get endpoint =>
      '/public-contractors/' +
      Uri.encodeComponent(widget.slug) +
      '/reviews/' +
      Uri.encodeComponent(widget.reviewId) +
      '/like';

  @override
  void initState() {
    super.initState();
    count = widget.initialCount;
    Future.microtask(load);
  }

  void apply(dynamic data) {
    if (!mounted || data is! Map) return;
    setState(() {
      if (data['likeCount'] is num) {
        count = (data['likeCount'] as num).toInt();
      }
      if (data['liked'] is bool) {
        liked = data['liked'] as bool;
      }
    });
  }

  Future<void> load() async {
    if (!mounted) return;
    try {
      final response = await ref.read(apiClientProvider).get(endpoint);
      if (!busy) apply(response.data);
    } catch (_) {
      // Keep the public count if viewer state is unavailable.
    }
  }

  Future<void> toggle() async {
    if (busy) return;
    setState(() => busy = true);

    try {
      final response = await ref
          .read(apiClientProvider)
          .post(endpoint, data: {'liked': !liked});
      apply(response.data);
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Unable to update like. Sign in or try again.'),
        ),
      );
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final color = liked ? const Color(0xff007e6d) : Colors.black54;

    return Padding(
      padding: const EdgeInsets.only(top: 10),
      child: Align(
        alignment: Alignment.centerLeft,
        child: TextButton.icon(
          onPressed: busy ? null : toggle,
          style: TextButton.styleFrom(
            foregroundColor: color,
            padding: EdgeInsets.zero,
            alignment: Alignment.centerLeft,
          ),
          icon: Icon(
            liked ? Icons.thumb_up : Icons.thumb_up_outlined,
            size: 19,
          ),
          label: Text(
            (liked ? 'Liked' : 'Like') +
                (count > 0 ? ' (' + count.toString() + ')' : ''),
            style: const TextStyle(
              fontSize: 14,
              decoration: TextDecoration.underline,
            ),
          ),
        ),
      ),
    );
  }
}
