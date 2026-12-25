import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/network/api_client.dart';

class QcMessageDialog extends ConsumerStatefulWidget {
  const QcMessageDialog({
    super.key,
    required this.slug,
    required this.businessName,
  });

  final String slug;
  final String businessName;

  @override
  ConsumerState<QcMessageDialog> createState() => QcMessageDialogState();
}

class QcMessageDialogState extends ConsumerState<QcMessageDialog> {
  final _form = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _phone = TextEditingController();
  final _message = TextEditingController();

  bool _sending = false;
  String? _error;

  Future<void> _submit() async {
    if (_sending || !_form.currentState!.validate()) return;

    setState(() {
      _sending = true;
      _error = null;
    });

    try {
      final response = await ref
          .read(apiClientProvider)
          .post(
            '/public-contractors/${Uri.encodeComponent(widget.slug)}/messages',
            data: {
              'name': _name.text.trim(),
              'email': _email.text.trim(),
              'phone': _phone.text.trim(),
              'message': _message.text.trim(),
            },
          );

      if (response.data is! Map || response.data['success'] != true) {
        throw StateError('Message not confirmed');
      }

      if (mounted) Navigator.of(context).pop(true);
    } catch (_) {
      if (mounted) {
        setState(() {
          _sending = false;
          _error = 'Could not send your message. Please try again later.';
        });
      }
    }
  }

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _phone.dispose();
    _message.dispose();
    super.dispose();
  }

  Widget _field(
    TextEditingController controller,
    String label,
    int limit, {
    bool requiredField = true,
    int lines = 1,
    TextInputType? keyboard,
  }) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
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
          if (requiredField && text.isEmpty) return 'Required';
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
  Widget build(BuildContext context) {
    return PopScope(
      canPop: !_sending,
      child: AlertDialog(
        backgroundColor: Colors.white,
        title: Text('Message ${widget.businessName}'),
        content: SizedBox(
          width: 440,
          child: SingleChildScrollView(
            child: Form(
              key: _form,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  _field(_name, 'Name', 120),
                  _field(
                    _email,
                    'Email',
                    254,
                    keyboard: TextInputType.emailAddress,
                  ),
                  _field(
                    _phone,
                    'Phone (optional)',
                    35,
                    requiredField: false,
                    keyboard: TextInputType.phone,
                  ),
                  _field(_message, 'Message', 5000, lines: 5),
                  if (_error != null)
                    Text(_error!, style: const TextStyle(color: Colors.red)),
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
            onPressed: _sending ? null : _submit,
            child: Text(_sending ? 'Sending...' : 'Send Message'),
          ),
        ],
      ),
    );
  }
}

Future<void> qcSendMessage(
  BuildContext context,
  String slug, {
  String businessName = 'Professional',
}) async {
  if (slug.isEmpty) return;
  final sent = await showDialog<bool>(
    context: context,
    barrierDismissible: false,
    builder: (_) => QcMessageDialog(slug: slug, businessName: businessName),
  );
  if (sent == true && context.mounted) {
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('Your message has been sent.')),
    );
  }
}
