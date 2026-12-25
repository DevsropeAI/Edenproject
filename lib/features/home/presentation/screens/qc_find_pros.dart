import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/network/api_client.dart';
import '../../../../core/config/app_config.dart';

final qcDiscoveryProvider = FutureProvider.autoDispose<Map<String, dynamic>>((
  ref,
) async {
  final api = ref.watch(apiClientProvider);
  final responses = await Future.wait([
    api.get('/public-contractors'),
    api.get('/services'),
  ]);
  final directory = responses[0].data;
  final catalogue = responses[1].data;
  return {
    'professionals': directory is Map ? directory['professionals'] : [],
    'projects': directory is Map ? directory['projects'] : [],
    'services': catalogue is List
        ? catalogue
        : catalogue is Map
        ? catalogue['services']
        : [],
  };
});

List<Map> qcRecords(dynamic value) =>
    value is List ? value.whereType<Map>().toList() : [];

String qcCover(Map pro) {
  final slug = pro['slug']?.toString() ?? '';
  final cover = pro['cover']?.toString() ?? '';
  if (slug.isEmpty || cover.isEmpty) return '';
  final base = AppConfig.apiBaseUrl.replaceFirst(RegExp(r'/$'), '');
  return '$base/public-contractors/${Uri.encodeComponent(slug)}/media/${Uri.encodeComponent(cover)}';
}

class QcFindPros extends ConsumerStatefulWidget {
  const QcFindPros({
    super.key,
    required this.onSearch,
    required this.serviceIds,
  });

  final List<String> serviceIds;
  final void Function(String area, String service) onSearch;

  @override
  ConsumerState<QcFindPros> createState() => _QcFindProsState();
}

class _QcFindProsState extends ConsumerState<QcFindPros> {
  final location = TextEditingController();
  String service = '';

  @override
  void dispose() {
    location.dispose();
    super.dispose();
  }

  Widget picture(Map? pro) {
    final url = pro == null ? '' : qcCover(pro);
    return Container(
      width: 104,
      height: 112,
      padding: const EdgeInsets.all(5),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(5),
        boxShadow: const [BoxShadow(color: Colors.black26, blurRadius: 8)],
      ),
      child: Column(
        children: [
          Expanded(
            child: url.isEmpty
                ? const Center(
                    child: Icon(
                      Icons.business_outlined,
                      size: 34,
                      color: Color(0xFF50786B),
                    ),
                  )
                : Image.network(
                    url,
                    width: double.infinity,
                    fit: BoxFit.cover,
                    errorBuilder: (_, _, _) =>
                        const Center(child: Icon(Icons.business_outlined)),
                  ),
          ),
          const SizedBox(height: 7),
          Text(
            pro?['name']?.toString() ?? 'Quality Pros',
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(
              fontSize: 11,
              color: Colors.black87,
              fontWeight: FontWeight.w600,
            ),
          ),
        ],
      ),
    );
  }

  InputDecoration decoration(String hint, IconData icon) => InputDecoration(
    hintText: hint,
    hintStyle: const TextStyle(fontSize: 14, color: Colors.black54),
    prefixIcon: Icon(icon, size: 19, color: Colors.black54),
    filled: true,
    fillColor: Colors.white,
    contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
    border: OutlineInputBorder(
      borderRadius: BorderRadius.circular(3),
      borderSide: BorderSide.none,
    ),
  );

  @override
  Widget build(BuildContext context) {
    final data = ref.watch(qcDiscoveryProvider);
    final pros = qcRecords(data.asData?.value['professionals']);
    final services = qcRecords(data.asData?.value['services']);
    const areas = <String>[
      'Toronto, ON',
      'Vaughan, ON',
      'Pickering, ON',
      'Scarborough, ON',
      'Mississauga, ON',
      'Oakville, ON',
      'Aurora, ON',
      'Markham, ON',
      'Brampton, ON',
      'Richmond Hill, ON',
      'Nobleton, ON',
      'Woodbridge, ON',
      'Etobicoke, ON',
      'Kleinburg, ON',
      'East York, ON',
    ];
    final options = <String, String>{
      for (final item in services)
        if (item['id'] != null &&
            item['title'] != null &&
            widget.serviceIds.contains(item['id'].toString()))
          item['id'].toString(): item['title'].toString(),
    };
    final pictures = pros
        .where((pro) => qcCover(pro).isNotEmpty)
        .take(3)
        .toList();
    Map? at(int i) => i < pictures.length ? pictures[i] : null;

    return Container(
      width: double.infinity,
      margin: const EdgeInsets.symmetric(vertical: 16),
      color: const Color(0xFF073B33),
      padding: const EdgeInsets.fromLTRB(20, 26, 20, 26),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SizedBox(
            height: 150,
            child: Stack(
              alignment: Alignment.center,
              children: [
                Positioned(
                  left: 12,
                  top: 22,
                  child: Transform.rotate(angle: -.19, child: picture(at(1))),
                ),
                Positioned(
                  right: 12,
                  top: 22,
                  child: Transform.rotate(angle: .19, child: picture(at(2))),
                ),
                Positioned(top: 4, child: picture(at(0))),
                Positioned(
                  bottom: 8,
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 18,
                      vertical: 7,
                    ),
                    decoration: BoxDecoration(
                      color: const Color(0xFF073B33),
                      borderRadius: BorderRadius.circular(20),
                    ),
                    child: const Text(
                      'Quality Pros',
                      style: TextStyle(
                        color: Colors.white,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),
          const Text(
            'Find top-tier pros near you',
            textAlign: TextAlign.center,
            style: TextStyle(
              color: Colors.white,
              fontSize: 22,
              height: 1.25,
              fontWeight: FontWeight.w600,
            ),
          ),
          const SizedBox(height: 22),
          const Text(
            'Location',
            style: TextStyle(color: Colors.white, fontSize: 13),
          ),
          const SizedBox(height: 6),
          DropdownButtonFormField<String>(
            initialValue: areas.contains(location.text)
                ? location.text
                : null,
            isExpanded: true,
            decoration: decoration(
              'Enter your city',
              Icons.location_on_outlined,
            ),
            dropdownColor: Colors.white,
            style: const TextStyle(
              color: Colors.black87,
              fontSize: 15,
            ),
            items: [
              for (final area in areas)
                DropdownMenuItem<String>(
                  value: area,
                  child: Text(area),
                ),
            ],
            onChanged: (value) {
              setState(() => location.text = value ?? '');
            },
          ),
          const SizedBox(height: 12),
          const Text(
            'Professional category',
            style: TextStyle(color: Colors.white, fontSize: 13),
          ),
          const SizedBox(height: 6),
          DropdownButtonFormField<String>(
            initialValue: options.containsKey(service) ? service : '',
            isExpanded: true,
            decoration: decoration('All professionals', Icons.work_outline),
            dropdownColor: Colors.white,
            style: const TextStyle(color: Colors.black87, fontSize: 15),
            items: [
              const DropdownMenuItem(
                value: '',
                child: Text('All professionals'),
              ),
              for (final entry in options.entries)
                DropdownMenuItem(
                  value: entry.key,
                  child: Text(entry.value, overflow: TextOverflow.ellipsis),
                ),
            ],
            onChanged: (value) => setState(() => service = value ?? ''),
          ),
          if (data.isLoading)
            const Padding(
              padding: EdgeInsets.only(top: 10),
              child: LinearProgressIndicator(),
            ),
          if (data.hasError)
            TextButton(
              onPressed: () => ref.invalidate(qcDiscoveryProvider),
              child: const Text(
                'Retry loading professionals',
                style: TextStyle(color: Colors.white),
              ),
            ),
          const SizedBox(height: 14),
          SizedBox(
            height: 44,
            child: FilledButton(
              style: FilledButton.styleFrom(
                backgroundColor: const Color(0xFF009B83),
                foregroundColor: Colors.white,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(3),
                ),
              ),
              onPressed: data.isLoading || data.hasError
                  ? null
                  : () {
                      FocusScope.of(context).unfocus();
                      widget.onSearch(location.text.trim(), service);
                    },
              child: const Text(
                'Find Quality Pros',
                style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
