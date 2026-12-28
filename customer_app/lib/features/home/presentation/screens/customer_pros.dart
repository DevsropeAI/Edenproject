import 'qc_message_dialog.dart';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/config/app_config.dart';
import '../../../../core/network/api_client.dart';
import '../../marketplace.dart';
import 'customer_inspiration_home.dart' show HomePicture;
import 'marketplace_screens.dart' show CustomerNavigation;

typedef _Record = Map<String, dynamic>;
const _green = Color(0xFF254529);
String _text(Object? value) => value?.toString().trim() ?? '';
List<String> _values(Object? value) =>
    value is List ? value.map(_text).where((v) => v.isNotEmpty).toList() : [];
List<_Record> _records(Object? value) => value is List
    ? value
          .whereType<Map>()
          .map((row) => Map<String, dynamic>.from(row))
          .toList()
    : [];

bool _matches(String query, Iterable<String> fields) {
  final haystack = fields.join(' ').toLowerCase();
  return query
      .trim()
      .toLowerCase()
      .split(RegExp(r'\s+'))
      .every(haystack.contains);
}

final _locationPromptSeen = NotifierProvider<_LocationPrompt, bool>(
  _LocationPrompt.new,
);

class _LocationPrompt extends Notifier<bool> {
  @override
  bool build() => false;
  void markSeen() => state = true;
}

final _directoryProvider = FutureProvider.autoDispose<_Record>((ref) async {
  final response = await ref
      .watch(apiClientProvider)
      .get('/public-contractors');
  return Map<String, dynamic>.from(response.data as Map);
});

class _ProsPage extends StatelessWidget {
  const _ProsPage({required this.title, required this.body});
  final String title;
  final Widget body;

  @override
  Widget build(BuildContext context) => Theme(
    data: ThemeData(
      useMaterial3: true,
      fontFamily: 'NunitoSans',
      colorScheme: ColorScheme.fromSeed(seedColor: _green),
      scaffoldBackgroundColor: Colors.white,
    ),
    child: Scaffold(
      appBar: AppBar(title: Text(title), backgroundColor: Colors.white),
      bottomNavigationBar: const CustomerNavigation(index: 0),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 760),
            child: body,
          ),
        ),
      ),
    ),
  );
}

class ProsServicesScreen extends ConsumerStatefulWidget {
  const ProsServicesScreen({super.key});
  @override
  ConsumerState<ProsServicesScreen> createState() => _ProsServicesScreenState();
}

class _ProsServicesScreenState extends ConsumerState<ProsServicesScreen> {
  String _query = '';

  void _open([String service = '']) => context.push(
    Uri(
      path: '/pros/results',
      queryParameters: {if (service.isNotEmpty) 'service': service},
    ).toString(),
  );

  @override
  Widget build(BuildContext context) {
    final catalogue = ref.watch(serviceDetailsProvider);
    final groups = <String, List<_Record>>{};
    for (final row in catalogue.value ?? <_Record>[]) {
      final title = _text(row['title']);
      if (title.isEmpty || _text(row['id']).isEmpty) continue;
      final category = _text(row['categoryName']);
      if (_matches(_query, [title, category, _text(row['description'])])) {
        groups
            .putIfAbsent(category.isEmpty ? 'Services' : category, () => [])
            .add(row);
      }
    }
    return _ProsPage(
      title: 'Find Quality Pros',
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 20),
        children: [
          Container(
            padding: const EdgeInsets.all(20),
            decoration: BoxDecoration(
              color: const Color(0xFFEAF3E6),
              borderRadius: BorderRadius.circular(20),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  'Find local pros for your project',
                  style: Theme.of(context).textTheme.headlineSmall,
                ),
                const SizedBox(height: 8),
                const Text(
                  'Choose a service to see professionals who offer it.',
                ),
                const SizedBox(height: 16),
                TextField(
                  onChanged: (value) => setState(() => _query = value),
                  textInputAction: TextInputAction.search,
                  onSubmitted: (_) {
                    final matches = groups.values.expand((group) => group);
                    if (matches.length == 1) _open(_text(matches.single['id']));
                  },
                  decoration: const InputDecoration(
                    filled: true,
                    fillColor: Colors.white,
                    border: OutlineInputBorder(),
                    prefixIcon: Icon(Icons.search),
                    hintText: 'Search services',
                  ),
                ),
                Align(
                  alignment: Alignment.centerLeft,
                  child: TextButton(
                    onPressed: () => _open(),
                    child: const Text('Browse all pros'),
                  ),
                ),
              ],
            ),
          ),
          if (catalogue.isLoading && !catalogue.hasValue)
            const LinearProgressIndicator()
          else if (catalogue.hasError && !catalogue.hasValue)
            TextButton(
              onPressed: () => ref.invalidate(serviceDetailsProvider),
              child: const Text('Retry services'),
            )
          else if (groups.isEmpty)
            const Padding(
              padding: EdgeInsets.only(top: 24),
              child: Text('No matching services. Try a different search.'),
            ),
          for (final group in groups.entries) ...[
            Padding(
              padding: const EdgeInsets.only(top: 24, bottom: 12),
              child: Text(
                group.key,
                style: Theme.of(context).textTheme.titleLarge,
              ),
            ),
            GridView.extent(
              maxCrossAxisExtent: 245,
              mainAxisExtent: 165,
              crossAxisSpacing: 12,
              mainAxisSpacing: 12,
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              children: [
                for (final service in group.value)
                  Card(
                    margin: EdgeInsets.zero,
                    clipBehavior: Clip.antiAlias,
                    child: InkWell(
                      onTap: () => _open(_text(service['id'])),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Expanded(
                            child: HomePicture(
                              url: _text(service['imageUrl']),
                              label: 'Service photo',
                            ),
                          ),
                          Padding(
                            padding: const EdgeInsets.all(10),
                            child: Text(
                              _text(service['title']),
                              maxLines: 2,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}

class ProsResultsScreen extends ConsumerStatefulWidget {
  const ProsResultsScreen({
    super.key,
    required this.initialService,
    this.initialArea = '',
  });
  final String initialService;
  final String initialArea;

  @override
  ConsumerState<ProsResultsScreen> createState() => _ProsResultsScreenState();
}

class _ProsResultsScreenState extends ConsumerState<ProsResultsScreen> {
  late String _service = widget.initialService;
  late String _location = widget.initialArea;
  String _project = '', _query = '', _sort = 'name';
  String _minimumRating = '';
  bool _locating = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted ||
          widget.initialArea.isNotEmpty ||
          widget.initialService.isEmpty ||
          ref.read(_locationPromptSeen))
        return;
      ref.read(_locationPromptSeen.notifier).markSeen();
      _chooseLocation();
    });
  }

  Future<void> _chooseLocation() async {
    String location = _location;
    final result = await showDialog<String>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('See local pros'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text('Find professionals by the areas they serve.'),
            const SizedBox(height: 14),
            TextFormField(
              initialValue: location,
              maxLength: 100,
              onChanged: (value) => location = value,
              decoration: const InputDecoration(
                labelText: 'City or service area',
              ),
              onFieldSubmitted: (value) =>
                  Navigator.pop(context, 'area:$value'),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Not now'),
          ),
          TextButton.icon(
            onPressed: () => Navigator.pop(context, 'gps'),
            icon: const Icon(Icons.my_location),
            label: const Text('Use my location'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, 'area:$location'),
            child: const Text('Apply'),
          ),
        ],
      ),
    );
    if (!mounted || result == null) return;
    if (result == 'gps') {
      await _useLocation();
    } else {
      setState(() => _location = result.substring(5).trim());
    }
  }

  Future<void> _useLocation() async {
    if (_locating) return;
    setState(() => _locating = true);
    try {
      if (!kIsWeb) {
        var permission = await Geolocator.checkPermission();
        if (permission == LocationPermission.denied) {
          permission = await Geolocator.requestPermission();
        }
        if (permission != LocationPermission.whileInUse &&
            permission != LocationPermission.always)
          throw StateError('Location denied');
      }
      final position = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.low,
          timeLimit: Duration(seconds: 12),
        ),
      );
      if (!mounted) return;
      final response = await ref
          .read(apiClientProvider)
          .post(
            '/public-contractors/location',
            data: {
              'lat': double.parse(position.latitude.toStringAsFixed(2)),
              'lng': double.parse(position.longitude.toStringAsFixed(2)),
            },
          );
      final city = _text(response.data['city']);
      if (city.isEmpty) throw StateError('City unavailable');
      if (mounted) setState(() => _location = city);
    } catch (_) {
      if (mounted)
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Location is unavailable. Enter your city to filter pros.',
            ),
          ),
        );
    } finally {
      if (mounted) setState(() => _locating = false);
    }
  }

  Future<void> _filters(
    Map<String, String> services,
    List<String> projects, {
    String? heading,
  }) async {
    String category = _service,
        project = _project,
        location = _location,
        sort = _sort,
        minimumRating = _minimumRating;
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (sheetContext) => StatefulBuilder(
        builder: (context, refresh) {
          Widget select(
            String label,
            String value,
            Map<String, String> items,
            ValueChanged<String> change,
          ) => DropdownButtonFormField<String>(
            initialValue: items.containsKey(value) ? value : '',
            isExpanded: true,
            decoration: InputDecoration(labelText: label),
            items: [
              for (final item in items.entries)
                DropdownMenuItem(
                  value: item.key,
                  child: Text(item.value, overflow: TextOverflow.ellipsis),
                ),
            ],
            onChanged: (value) => refresh(() => change(value!)),
          );
          return SingleChildScrollView(
            padding: EdgeInsets.fromLTRB(
              24,
              24,
              24,
              24 + MediaQuery.viewInsetsOf(context).bottom,
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  heading ?? 'Filter professionals',
                  style: Theme.of(context).textTheme.titleLarge,
                ),
                const SizedBox(height: 12),
                if (heading != 'Project type')
                  select('Pro category', category, {
                    '': 'All services',
                    ...services,
                  }, (value) => category = value),
                if (heading != 'Pro category')
                  select('Project type', project, {
                    '': 'Any project type',
                    for (final tag in projects) tag: tag,
                  }, (value) => project = value),
                if (heading == null) ...[
                  TextFormField(
                    initialValue: location,
                    maxLength: 100,
                    onChanged: (value) => location = value,
                    decoration: const InputDecoration(
                      labelText: 'City or service area',
                    ),
                  ),
                  select('Minimum rating', minimumRating, const {
                    '': 'Any rating',
                    '4': '4 stars and up',
                    '4.5': '4.5 stars and up',
                    '5': '5 stars',
                  }, (value) => minimumRating = value),
                  select('Sort by', sort, const {
                    'name': 'Name',
                    'rating': 'Highest rated',
                    'projects': 'Most pictured projects',
                  }, (value) => sort = value),
                ],
                const SizedBox(height: 20),
                FilledButton(
                  onPressed: () {
                    setState(() {
                      _service = category;
                      _project = project;
                      _location = location.trim();
                      _sort = sort;
                      _minimumRating = minimumRating;
                    });
                    Navigator.pop(sheetContext);
                  },
                  child: const Text('Apply filters'),
                ),
              ],
            ),
          );
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final directory = ref.watch(_directoryProvider);
    final services = ref.watch(serviceDetailsProvider);
    final names = {
      for (final row in services.value ?? <_Record>[])
        _text(row['id']): _text(row['title']),
    };
    final projects = <String, List<_Record>>{};
    final tags = <String>{};
    for (final project in _records(directory.value?['projects'])) {
      projects.putIfAbsent(_text(project['slug']), () => []).add(project);
      tags.addAll(_values(project['tags']));
    }
    final projectTypes = tags.toList()..sort();
    final minimumRating = num.tryParse(_minimumRating) ?? 0;
    final pros = _records(directory.value?['professionals']).where((pro) {
      final ids = _values(pro['serviceIds']);
      final areas = _values(pro['areas']);
      final work = projects[_text(pro['slug'])] ?? <_Record>[];
      return (_service.isEmpty || ids.contains(_service)) &&
          (num.tryParse(_text(pro['rating'])) ?? 0) >= minimumRating &&
          (_location.isEmpty ||
              areas.any((area) => _matches(_location, [area]))) &&
          (_project.isEmpty ||
              work.any((item) => _values(item['tags']).contains(_project))) &&
          _matches(_query, [
            _text(pro['name']),
            _text(pro['category']),
            ...areas,
            ...ids.map((id) => names[id] ?? ''),
            for (final item in work) ...[
              _text(item['name']),
              ..._values(item['tags']),
            ],
          ]);
    }).toList();
    num metric(_Record pro) => switch (_sort) {
      'rating' => num.tryParse(_text(pro['rating'])) ?? 0,
      'projects' => projects[_text(pro['slug'])]?.length ?? 0,
      _ => 0,
    };
    pros.sort((a, b) {
      final score = metric(b).compareTo(metric(a));
      return score != 0
          ? score
          : _text(a['name'])
                .toLowerCase()
                .compareTo(_text(b['name']).toLowerCase());
    });
    return _ProsPage(
      title: names[_service] ?? 'Quality Pros',
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
        children: [
          if (_service.isNotEmpty) ...[
            FilledButton.icon(
              onPressed: () => context.push(
                '/request-service/${Uri.encodeComponent(_service)}',
              ),
              icon: const Icon(Icons.assignment_outlined),
              label: const Text('Tell us about your project'),
            ),
            const Padding(
              padding: EdgeInsets.only(top: 6, bottom: 16),
              child: Text(
                'Answer the service questions and send your request to Quality Copilot.',
              ),
            ),
          ] else ...[
            FilledButton(
              onPressed: () => context.push('/explore-services'),
              child: const Text('Select a service and request a quote'),
            ),
            const SizedBox(height: 16),
          ],
          TextField(
            onChanged: (value) => setState(() => _query = value),
            decoration: const InputDecoration(
              prefixIcon: Icon(Icons.search),
              border: OutlineInputBorder(),
              hintText: 'Search professionals',
            ),
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 8,
            runSpacing: 6,
            children: [
              ActionChip(
                avatar: const Icon(Icons.tune, size: 18),
                label: const Text('All filters'),
                onPressed: () => _filters(names, projectTypes),
              ),
              ActionChip(
                label: Text(_location.isEmpty ? 'Location' : _location),
                onPressed: _locating ? null : _chooseLocation,
              ),
              ActionChip(
                label: const Text('Pro category'),
                onPressed: () =>
                    _filters(names, projectTypes, heading: 'Pro category'),
              ),
              ActionChip(
                label: const Text('Project type'),
                onPressed: () =>
                    _filters(names, projectTypes, heading: 'Project type'),
              ),
              if (_service.isNotEmpty)
                InputChip(
                  label: Text(names[_service] ?? _service),
                  onDeleted: () => setState(() => _service = ''),
                ),
              if (_location.isNotEmpty)
                InputChip(
                  label: Text(_location),
                  onDeleted: () => setState(() => _location = ''),
                ),
              if (_project.isNotEmpty)
                InputChip(
                  label: Text(_project),
                  onDeleted: () => setState(() => _project = ''),
                ),
              if (_minimumRating.isNotEmpty)
                InputChip(
                  label: Text('$_minimumRating+ stars'),
                  onDeleted: () => setState(() => _minimumRating = ''),
                ),
            ],
          ),
          if (_locating) const LinearProgressIndicator(),
          const SizedBox(height: 16),
          if (directory.isLoading && !directory.hasValue)
            const Center(child: CircularProgressIndicator())
          else if (directory.hasError && !directory.hasValue)
            TextButton(
              onPressed: () => ref.invalidate(_directoryProvider),
              child: const Text('Retry loading professionals'),
            )
          else ...[
            Text(
              '${pros.length} ${pros.length == 1 ? 'professional' : 'professionals'}',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            if (pros.isEmpty) ...[
              const SizedBox(height: 12),
              const Text(
                'No professionals match your search. Try changing the filters.',
              ),
            ],
            for (final pro in pros)
              _ProCard(
                key: ValueKey(pro['slug']),
                pro: pro,
                projects: projects[_text(pro['slug'])] ?? const [],
              ),
          ],
        ],
      ),
    );
  }
}

class _ProCard extends StatefulWidget {
  const _ProCard({super.key, required this.pro, required this.projects});

  final _Record pro;
  final List<_Record> projects;

  @override
  State<_ProCard> createState() => _ProCardState();
}

class _ProCardState extends State<_ProCard> {
  int _photoIndex = 0;

  @override
  Widget build(BuildContext context) {
    final pro = widget.pro;
    final slug = Uri.encodeComponent(_text(pro['slug']));
    final name = _text(pro['name']);
    final images = {
      _text(pro['cover']),
      for (final project in widget.projects) _text(project['image']),
    }.where((id) => id.isNotEmpty).take(6).toList();

    final areas = _values(pro['areas']);
    final rating = num.tryParse(_text(pro['rating']));
    final category = _text(pro['category']);
    final description = _text(pro['description']).trim();
    final base = AppConfig.apiBaseUrl.replaceFirst(RegExp(r'/+$'), '');
    final profile = '$base/public-contractors/$slug';

    void open() => context.push('/pros/profile/$slug');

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
                        child: HomePicture(
                          url:
                              '$profile/media/${Uri.encodeComponent(images[index])}',
                          label: name,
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
                    width: 54,
                    height: 54,
                    padding: const EdgeInsets.all(2),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      shape: BoxShape.circle,
                      border: Border.all(color: const Color(0xFFDDDDDD)),
                    ),
                    child: ClipOval(
                      child: pro['hasLogo'] == true
                          ? Image.network(
                              '${const String.fromEnvironment('EDEN_WEBSITE_URL', defaultValue: 'https://qualitycopilot.ca')}/$slug/logo',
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
                        '${rating.toStringAsFixed(1)} (${_text(pro['reviewCount'])} reviews)',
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
                    _text(pro['slug']),
                    businessName: _text(pro['name']),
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
