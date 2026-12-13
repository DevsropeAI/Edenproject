import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';

import '../../../../core/network/api_client.dart';
import '../../../auth/data/repositories/auth_repository.dart';
import '../../../auth/providers/auth_provider.dart';
import 'marketplace_screens.dart';

final contractorBusinessProvider =
    FutureProvider.autoDispose<Map<String, dynamic>>((ref) async {
      ref.watch(activeAccountIdProvider);
      final response = await ref
          .watch(apiClientProvider)
          .get('/contractor-onboarding');
      return Map<String, dynamic>.from(response.data as Map);
    });

class ContractorBusinessScreen extends ConsumerStatefulWidget {
  const ContractorBusinessScreen({super.key});
  @override
  ConsumerState<ContractorBusinessScreen> createState() =>
      _ContractorBusinessScreenState();
}

class _ContractorBusinessScreenState
    extends ConsumerState<ContractorBusinessScreen> {
  bool _busy = false;
  String? _message;
  Future<void> _upload(String kind) async {
    try {
      final photo = await ImagePicker().pickImage(
        source: ImageSource.gallery,
        maxWidth: 1800,
        imageQuality: 85,
      );
      if (photo == null || !mounted) return;
      final bytes = await photo.readAsBytes();
      if (bytes.length > 2 * 1024 * 1024) {
        setState(() => _message = 'Choose an image under 2 MB.');
        return;
      }
      setState(() => _busy = true);
      await ref
          .read(apiClientProvider)
          .post(
            '/contractor-onboarding/documents/$kind',
            data: {'image': base64Encode(bytes)},
          );
      ref.invalidate(contractorBusinessProvider);
      if (mounted) {
        setState(
          () => _message = 'Document saved. Identification, insurance and licence updates require a new verification review.',
        );
      }
    } catch (error) {
      if (mounted) setState(() => _message = apiError(error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _reviewAgreement(Map agreement) async {
    final snapshot = agreement['snapshot'] as Map;
    final template = snapshot['template'] as Map;
    final profile = snapshot['profile'] as Map;

    final proceed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(template['title'].toString()),
        content: SizedBox(
          width: 620,
          child: SingleChildScrollView(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text("Revision: ${agreement['version']}"),
                const SizedBox(height: 12),
                if (template['isPlaceholder'] == true)
                  const Text(
                    'For review and acknowledgement. Terms remain subject to company approval.',
                  ),
                const SizedBox(height: 16),
                Text(
                  'Contractor information',
                  style: Theme.of(dialogContext).textTheme.titleLarge,
                ),
                for (final entry in profile.entries)
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    title: Text(_label(entry.key.toString())),
                    subtitle: Text(_value(entry.value)),
                  ),
                const Divider(),
                for (final section in template['sections'] as List) ...[
                  const SizedBox(height: 16),
                  Text(
                    section['heading'].toString(),
                    style: Theme.of(dialogContext).textTheme.titleMedium,
                  ),
                  const SizedBox(height: 8),
                  Text(section['text'].toString()),
                ],
                if (agreement['signature'] != null) ...[
                  const Divider(),
                  Text("Signed by ${agreement['signature']['name']}"),
                  Text(_value(agreement['signature']['signedAt'])),
                ],
              ],
            ),
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, false),
            child: const Text('Close'),
          ),
          if (agreement['status'] == 'sent')
            FilledButton(
              onPressed: () => Navigator.pop(dialogContext, true),
              child: const Text('Continue to signature'),
            ),
        ],
      ),
    );

    if (proceed == true && mounted && !_busy) {
      await _sign(agreement);
    }
  }

  Future<void> _sign(Map agreement) async {
    String signerName = '';
    bool consent = false;
    final signer = await showDialog<String>(
      context: context,
      builder: (context) => StatefulBuilder(
        builder: (context, update) => AlertDialog(
          title: const Text('Acknowledge contractor agreement'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Text(
                  'Your name, consent, timestamp and exact document revision will be recorded and sent to Quality Copilot. Unapproved terms remain subject to company approval.',
                ),
                const SizedBox(height: 16),
                TextField(
                  maxLength: 100,
                  decoration: const InputDecoration(labelText: 'Full name'),
                  onChanged: (value) => update(() => signerName = value),
                ),
                CheckboxListTile(
                  contentPadding: EdgeInsets.zero,
                  value: consent,
                  onChanged: (value) => update(() => consent = value ?? false),
                  title: const Text(
                    'I reviewed this agreement, am authorized to sign and consent to this electronic acknowledgement.',
                  ),
                ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: consent && signerName.trim().length >= 2
                  ? () => Navigator.pop(context, signerName.trim())
                  : null,
              child: const Text('Sign acknowledgement'),
            ),
          ],
        ),
      ),
    );
    if (signer == null || !mounted) return;
    setState(() => _busy = true);
    try {
      final response = await ref
          .read(apiClientProvider)
          .post(
            '/contractor-onboarding/agreements/${agreement['id']}/sign',
            data: {
              'name': signer,
              'consent': true,
              'contentHash': agreement['content_hash'],
            },
          );
      ref.invalidate(contractorBusinessProvider);
      if (mounted) {
        setState(
          () => _message = response.data['emailStatus'] == 'sent'
              ? 'Agreement signed. A PDF copy was emailed to Quality Copilot.'
              : 'Agreement signed and saved. The email copy could not be delivered; admin can retry it.',
        );
      }
    } catch (error) {
      if (mounted) setState(() => _message = apiError(error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  String _label(String key) =>
      key.replaceAllMapped(RegExp(r'[A-Z]'), (match) => ' ${match[0]}');
  String _value(dynamic value) {
    if (value == null || value == '') return 'Not provided';
    if (value is List) {
      return value
          .map(
            (item) => item is Map
                ? [
                    item['city'],
                    item['state'],
                    item['country'],
                  ].where((v) => v != null && v != '').join(', ')
                : item.toString(),
          )
          .join('; ');
    }
    return value.toString();
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(contractorBusinessProvider);
    return MarketPage(
      title: 'Business profile & agreements',
      nav: 2,
      children: [
        if (_message != null) MarketCard(children: [Text(_message!)]),
        if (state.isLoading) const Center(child: CircularProgressIndicator()),
        if (state.hasError)
          MarketCard(
            children: [
              Text(apiError(state.error!)),
              TextButton(
                onPressed: () => ref.invalidate(contractorBusinessProvider),
                child: const Text('Try again'),
              ),
            ],
          ),
        if (state.value case final data?) ...[
          if ((data['agreements'] as List).isEmpty)
            const MarketCard(
              children: [
                MarketHeading('Contractor agreement'),
                Text('No agreement has been issued yet. Contact your administrator.'),
              ],
            ),
          for (final agreement in data['agreements'] as List)
            MarketCard(
              children: [
                const MarketHeading('Contractor Service Agreement'),
                Text("Revision ${agreement['version']}"),
                Text(
                  agreement['status'] == 'signed'
                    ? 'Signed'
                    : agreement['status'] == 'sent'
                      ? 'Awaiting your acknowledgement'
                      : 'Not yet issued',
                ),
                const SizedBox(height: 8),
                if (agreement['signature'] != null)
                  Text("Signed by ${agreement['signature']['name']}"),
                OutlinedButton.icon(
                  onPressed: _busy ? null : () => _reviewAgreement(agreement),
                  icon: const Icon(Icons.description_outlined),
                  label: Text(
                    agreement['status'] == 'sent'
                      ? 'Read full agreement and sign'
                      : 'View full agreement',
                  ),
                ),
              ],
            ),
          MarketCard(
            children: [
              Text(
                data['profile']?['businessName'] ?? data['user']['name'],
                style: Theme.of(context).textTheme.titleLarge,
              ),
              Text('${data['user']['email']}'),
              Text('${data['user']['phone']}'),
              if (data['profile'] == null)
                const Text(
                  'Your account is ready. An admin can complete your business profile when needed.',
                ),
              if (data['profile'] is Map) ...[
                for (final entry in (data['profile'] as Map).entries)
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    title: Text(_label(entry.key.toString())),
                    subtitle: Text(_value(entry.value)),
                  ),
              ],
              const MarketHeading('Selected sub-services', compact: true),
              Text(
                (data['subservices'] as List)
                        .map((item) => item['name'])
                        .join(', ')
                        .isEmpty
                    ? 'None selected'
                    : (data['subservices'] as List)
                          .map((item) => item['name'])
                          .join(', '),
              ),
            ],
          ),
          MarketCard(
            children: [
              const MarketHeading('Contractor documents'),
              const Text(
                'JPEG, PNG or WebP, up to 2 MB. Identification, insurance and licence are required for verification. Logo and previous work are optional.',
              ),
              for (final item in const {
                'profile': 'Logo / profile photo',
                'identification': 'Identification',
                'insurance': 'Insurance',
                'license': 'Licence / badge',
                'reference': 'Reference / previous work',
              }.entries)
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(item.value),
                  subtitle: Text(
                    (data['documents'] as List).contains(item.key)
                        ? 'Uploaded'
                        : 'Not uploaded',
                  ),
                  trailing: IconButton(
                    tooltip: 'Upload ${item.value}',
                    onPressed: _busy ? null : () => _upload(item.key),
                    icon: const Icon(Icons.upload_file_outlined),
                  ),
                ),
            ],
          ),

        ],
      ],
    );
  }
}
