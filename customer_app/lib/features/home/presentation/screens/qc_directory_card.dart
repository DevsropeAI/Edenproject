import 'package:flutter/material.dart';

import '../../../../core/config/app_config.dart';
import 'qc_message_dialog.dart';

String _qcText(dynamic value) => value?.toString() ?? '';
List<String> _qcValues(dynamic value) =>
    value is List ? value.whereType<String>().toList() : [];

class QcDirectoryCard extends StatefulWidget {
  const QcDirectoryCard({
    super.key,
    required this.pro,
    required this.projects,
    required this.onOpen,
  });

  final VoidCallback onOpen;

  final Map pro;
  final List<Map> projects;

  @override
  State<QcDirectoryCard> createState() => QcDirectoryCardState();
}

class QcDirectoryCardState extends State<QcDirectoryCard> {
  int _photoIndex = 0;

  @override
  Widget build(BuildContext context) {
    final pro = widget.pro;
    final slug = Uri.encodeComponent(_qcText(pro['slug']));
    final name = _qcText(pro['name']);
    final images = {
      _qcText(pro['cover']),
      for (final project in widget.projects) _qcText(project['image']),
    }.where((id) => id.isNotEmpty).take(6).toList();

    final areas = _qcValues(pro['areas']);
    final rating = num.tryParse(_qcText(pro['rating']));
    final category = _qcText(pro['category']);
    final description = _qcText(pro['description']).trim();
    final base = AppConfig.apiBaseUrl.replaceFirst(RegExp(r'/+$'), '');
    final profile = '$base/public-contractors/$slug';
    const website = String.fromEnvironment(
      'EDEN_WEBSITE_URL',
      defaultValue: 'https://qualitycopilot.ca',
    );
    final logoUrl = '${website.replaceFirst(RegExp(r'/+$'), '')}/$slug/logo';

    void open() => widget.onOpen();

    return Container(
      margin: const EdgeInsets.only(top: 12, bottom: 8),
      decoration: BoxDecoration(
        color: Colors.white,
        border: Border.all(color: const Color(0xFFDDDDDD)),
        borderRadius: BorderRadius.circular(3),
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Stack(
            children: [
              if (images.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.only(bottom: 24),
                  child: AspectRatio(
                    aspectRatio: 2.1,
                    child: PageView.builder(
                      itemCount: images.length,
                      onPageChanged: (index) =>
                          setState(() => _photoIndex = index),
                      itemBuilder: (context, index) => GestureDetector(
                        onTap: open,
                        child: Image.network(
                          '$profile/media/${Uri.encodeComponent(images[index])}',
                          width: double.infinity,
                          fit: BoxFit.cover,
                          errorBuilder: (_, _, _) => const ColoredBox(
                            color: Color(0xFFECECEC),
                            child: Center(child: Icon(Icons.image_outlined)),
                          ),
                        ),
                      ),
                    ),
                  ),
                )
              else
                const SizedBox(height: 76),
              if (images.length > 1)
                Positioned(
                  bottom: 36,
                  left: 0,
                  right: 0,
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      for (var i = 0; i < images.length; i++)
                        Container(
                          width: 6,
                          height: 6,
                          margin: const EdgeInsets.symmetric(horizontal: 3),
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            color: i == _photoIndex
                                ? Colors.white
                                : Colors.white54,
                          ),
                        ),
                    ],
                  ),
                ),
              Positioned(
                bottom: 0,
                left: 16,
                child: GestureDetector(
                  onTap: open,
                  child: Container(
                    width: 48,
                    height: 48,
                    padding: const EdgeInsets.all(2),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      shape: BoxShape.circle,
                      border: Border.all(color: const Color(0xFFDDDDDD)),
                    ),
                    child: ClipOval(
                      child: pro['hasLogo'] == true
                          ? Image.network(
                              logoUrl,
                              fit: BoxFit.contain,
                              errorBuilder: (_, error, stack) => const Icon(
                                Icons.business,
                                color: Colors.grey,
                              ),
                            )
                          : const Icon(Icons.business, color: Colors.grey),
                    ),
                  ),
                ),
              ),
            ],
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                InkWell(
                  onTap: open,
                  child: Text(
                    name,
                    style: const TextStyle(
                      fontSize: 18,
                      height: 1.3,
                      fontWeight: FontWeight.w600,
                      color: Color(0xFF222222),
                    ),
                  ),
                ),
                if (category.isNotEmpty) ...[
                  const SizedBox(height: 4),
                  Text(category, style: const TextStyle(fontSize: 14)),
                ],
                if (rating != null && rating > 0) ...[
                  const SizedBox(height: 6),
                  Wrap(
                    spacing: 5,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      for (var i = 1; i <= 5; i++)
                        Icon(
                          rating >= i
                              ? Icons.star
                              : rating >= i - 0.5
                              ? Icons.star_half
                              : Icons.star_border,
                          size: 16,
                          color: const Color(0xFFB18B36),
                        ),
                      Text(
                        '${rating.toStringAsFixed(1)} (${_qcText(pro['reviewCount'])} reviews)',
                        style: const TextStyle(fontSize: 13),
                      ),
                    ],
                  ),
                ],
                if (description.isNotEmpty) ...[
                  const SizedBox(height: 12),
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Icon(
                        Icons.work_outline,
                        size: 18,
                        color: Color(0xFF666666),
                      ),
                      const SizedBox(width: 6),
                      Expanded(
                        child: Text(
                          description,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 14, height: 1.5),
                        ),
                      ),
                    ],
                  ),
                ],
                if (areas.isNotEmpty) ...[
                  const SizedBox(height: 12),
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Icon(
                        Icons.location_on_outlined,
                        size: 18,
                        color: Color(0xFF666666),
                      ),
                      const SizedBox(width: 6),
                      Expanded(
                        child: Text(
                          areas.join(', '),
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 14, height: 1.5),
                        ),
                      ),
                    ],
                  ),
                ],
                const SizedBox(height: 14),

                FilledButton.icon(
                  onPressed: () => qcSendMessage(
                    context,
                    _qcText(pro['slug']),
                    businessName: _qcText(pro['name']),
                  ),
                  style: FilledButton.styleFrom(
                    backgroundColor: Colors.black,
                    foregroundColor: Colors.white,
                    minimumSize: const Size.fromHeight(42),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(3),
                    ),
                  ),
                  icon: const Icon(Icons.mail_outline, size: 19),
                  label: const Text(
                    'Send Message',
                    style: TextStyle(fontSize: 15),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
