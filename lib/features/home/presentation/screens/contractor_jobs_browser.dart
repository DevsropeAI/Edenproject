import 'project_request_fields.dart';
import 'admin_job_update.dart';
import '../../../../core/widgets/desktop_workspace.dart';

import 'package:flutter/foundation.dart';
import 'package:geolocator/geolocator.dart';

import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import 'package:intl/intl.dart';
import 'package:pointer_interceptor/pointer_interceptor.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/widgets/glass_controls.dart';
import '../../marketplace.dart';
import 'google_marketplace_canvas.dart';
import 'marketplace_screens.dart'
    show bookingDateLabel, BookingMessageButton, JobRequirements;

enum ContractorJobTab { available, active, completed, cancelled }

List<Booking> contractorTabJobs(
  List<Booking> jobs,
  ContractorJobTab tab,
  bool available,
) {
  final visible = jobs.where((job) {
    if (job.declined) return false;
    return switch (tab) {
      ContractorJobTab.available =>
        job.status == JobStatus.searching &&
            job.dispatchStatus != 'rejected' &&
            (job.bookingType != 'long_term' ||
                job.dispatchStatus == 'assigned') &&
            (available || job.dispatchStatus == 'assigned'),
      ContractorJobTab.active => ![
        JobStatus.searching,
        JobStatus.completed,
        JobStatus.cancelled,
      ].contains(job.status),
      ContractorJobTab.completed => job.status == JobStatus.completed,
      ContractorJobTab.cancelled => job.status == JobStatus.cancelled,
    };
  }).toList();
  if (tab == ContractorJobTab.available) {
    visible.sort((a, b) => b.id.compareTo(a.id));
  }
  return visible;
}

List<Map<String, dynamic>> contractorJobMarkers(
  List<Booking> jobs, {
  ({double latitude, double longitude})? position,
}) => [
  if (position != null)
    {
      'id': 'self',
      'kind': 'contractor',
      'title': 'Your location',
      'online': true,
      'latitude': position.latitude,
      'longitude': position.longitude,
    },
  for (final job in jobs.where((job) => job.property.pin != null))
    {
      'id': 'job-${job.id}',
      'bookingId': job.id,
      'kind': job.status == JobStatus.completed
          ? 'completed'
          : job.status == JobStatus.searching
          ? 'customer'
          : 'active',
      'title': job.service.label,
      'detail': job.property.fullAddress,
      'latitude': job.property.pin!.latitude,
      'longitude': job.property.pin!.longitude,
    },
];

typedef ContractorMapBuilder = Widget Function(
  List<Booking> jobs,
  int? selectedId,
  ValueChanged<int> onSelected,
);

/// Wide-browser preview only. Phone browsers and native apps keep their card.
class ContractorJobDesktopPreview extends StatelessWidget {
  const ContractorJobDesktopPreview({
    super.key,
    required this.booking,
    required this.onOpen,
  });
  final Booking booking;
  final VoidCallback onOpen;
  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return SizedBox(
      key: const Key('desktop-job-preview'),
      width: double.infinity,
      child: GlassCard(
        child: LayoutBuilder(
          builder: (context, constraints) {
            final horizontal = constraints.maxWidth >= 700;
            final heading = Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(booking.service.label, style: text.headlineSmall),
                const SizedBox(height: EdenSpacing.sm),
                if (booking.customerName case final name?)
                  Text('Customer: $name'),
                Text(booking.property.fullAddress),
                const SizedBox(height: EdenSpacing.sm),
                Text(
                  '${booking.status.label} · ${bookingDateLabel(booking)}',
                  style: text.bodySmall,
                ),
              ],
            );
            final actions = Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(booking.amountLabel, style: text.titleMedium),
                const SizedBox(height: EdenSpacing.gap),
                FilledButton.icon(
                  onPressed: onOpen,
                  icon: const Icon(Icons.arrow_forward),
                  label: const Text('View job details'),
                ),
                if (booking.status != JobStatus.searching)
                  BookingMessageButton(booking: booking, contractor: true),
              ],
            );
            final project = Column(
              key: const Key('desktop-job-project'),
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Project overview', style: text.titleMedium),
                const SizedBox(height: EdenSpacing.gap),
                ProjectRequestDetails(
                  answers: booking.project,
                  showPrivate: booking.status != JobStatus.searching,
                ),
              ],
            );
            final property = JobRequirements(
              booking,
              key: const Key('desktop-job-property'),
            );
            return Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (horizontal)
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Expanded(flex: 3, child: heading),
                      const SizedBox(width: EdenSpacing.section),
                      Expanded(flex: 2, child: actions),
                    ],
                  )
                else ...[
                  heading,
                  const SizedBox(height: EdenSpacing.screen),
                  actions,
                ],
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: EdenSpacing.gap),
                  child: Divider(),
                ),
                if (horizontal)
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Expanded(flex: 3, child: project),
                      const SizedBox(width: EdenSpacing.section),
                      Expanded(flex: 2, child: property),
                    ],
                  )
                else ...[
                  project,
                  const SizedBox(height: EdenSpacing.section),
                  property,
                ],
              ],
            );
          },
        ),
      ),
    );
  }
}

class ContractorJobsBrowser extends StatefulWidget {
  const ContractorJobsBrowser({
    super.key,
    required this.jobs,
    required this.available,
    required this.onAvailabilityChanged,
    required this.onRefresh,
    required this.onOpen,
    this.mapBuilder,
  });
  final List<Booking> jobs;
  final bool available;
  final ValueChanged<bool> onAvailabilityChanged;
  final VoidCallback onRefresh;
  final ValueChanged<Booking> onOpen;
  final ContractorMapBuilder? mapBuilder;

  @override
  State<ContractorJobsBrowser> createState() => _ContractorJobsBrowserState();
}

class _ContractorJobsBrowserState extends State<ContractorJobsBrowser> {
  ContractorJobTab _tab = ContractorJobTab.available;
  int? _selectedId;
  bool _showAllPins = true;
  int _cameraRevision = 0;
  final _scroll = ScrollController();
  double _cardExtent = 300;
  double? _mobileMapHeight;
  bool _draggingSheet = false;

  double get _defaultMapHeight {
    final selected = _selected != null;
    final viewportHeight = MediaQuery.sizeOf(context).height;
    return (viewportHeight * .48 + (selected ? 80 : 0))
        .clamp(selected ? 380.0 : 320.0, selected ? 560.0 : 480.0);
  }

  void _resizeSheet(double delta) => setState(() {
    _mobileMapHeight = ((_mobileMapHeight ?? _defaultMapHeight) + delta)
        .clamp(170.0, 560.0);
  });

  void _toggleSheet() => setState(() {
    _mobileMapHeight = (_mobileMapHeight ?? _defaultMapHeight) > 170
        ? 170
        : null;
  });
  Position? _position;
  bool _locating = false;
  String? _locationMessage;
  @override
  void initState() {
    super.initState();
    if (widget.mapBuilder == null) _locate(overview: true);
  }

  Future<void> _locate({bool overview = false}) async {
    if (_locating) return;
    setState(() {
      _locating = true;
      _locationMessage = null;
      _showAllPins = overview;
      _selectedId = null;
      _cameraRevision++;
    });
    try {
      if (!kIsWeb) {
        var permission = await Geolocator.checkPermission();
        if (permission == LocationPermission.denied)
          permission = await Geolocator.requestPermission();
        if (permission == LocationPermission.denied ||
            permission == LocationPermission.deniedForever)
          throw StateError('permission');
      }
      final position = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.high,
          timeLimit: Duration(seconds: 15),
        ),
      );
      if (mounted) setState(() => _position = position);
    } catch (_) {
      if (mounted)
        setState(
          () => _locationMessage = 'Your location is unavailable. Allow location access, then retry. You can still explore the map and jobs.',
        );
    } finally {
      if (mounted) setState(() => _locating = false);
    }
  }

  late Future<Map<String, dynamic>> _config = _loadConfig();
  Future<Map<String, dynamic>> _loadConfig() async => Map<String, dynamic>.from(
    jsonDecode(await rootBundle.loadString('shared/map_markers.json')) as Map,
  );
  List<Booking> get _jobs {
    return contractorTabJobs(widget.jobs, _tab, widget.available);
  }

  Booking? get _selected =>
      _jobs.where((job) => job.id == _selectedId).firstOrNull;

  void _select(int id, {bool scroll = false}) {
    final index = _jobs.indexWhere((job) => job.id == id);
    if (index < 0) return;
    setState(() {
      _selectedId = id;
      _showAllPins = false;
    });
    if (scroll && _scroll.hasClients) {
      _scroll.animateTo(
        (index * _cardExtent).clamp(0, _scroll.position.maxScrollExtent),
        duration: const Duration(milliseconds: 280),
        curve: Curves.easeOutCubic,
      );
    }
  }

  @override
  void didUpdateWidget(covariant ContractorJobsBrowser oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (_selectedId != null && _selected == null) _selectedId = null;
    if (_tab == ContractorJobTab.available) {
      final previous = contractorTabJobs(
        oldWidget.jobs,
        _tab,
        oldWidget.available,
      ).firstOrNull?.id;
      final latest = _jobs.firstOrNull?.id;
      if (latest != null && (previous == null || latest > previous)) {
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (mounted &&
              _tab == ContractorJobTab.available &&
              _scroll.hasClients) {
            _scroll.jumpTo(0);
          }
        });
      }
    }
  }

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  Widget _map(List<Booking> jobs) {
    final pinned = jobs.where((job) => job.property.pin != null).toList();
    if (widget.mapBuilder != null) {
      return widget.mapBuilder!(
        pinned,
        _selectedId,
        (id) => _select(id, scroll: true),
      );
    }
    if (!kIsWeb) {
      final position = _position;
      final current = position == null
          ? null : LatLng(position.latitude, position.longitude);
      final points = <LatLng>[
        if (current != null) current,
        for (final job in pinned)
          LatLng(job.property.pin!.latitude, job.property.pin!.longitude),
      ];
      final pin = _selected?.property.pin;
      final focus = pin == null ? null : LatLng(pin.latitude, pin.longitude);
      return FlutterMap(
        key: ValueKey((_tab, _selectedId, _cameraRevision, position?.timestamp,
          points.isEmpty ? null : points.first)),
        options: MapOptions(
          initialCenter: focus ?? points.firstOrNull ?? const LatLng(20, 0),
          initialZoom: focus != null ? 16 : points.isEmpty ? 2 : 12,
          initialCameraFit: focus == null && _showAllPins &&
                  points.toSet().length > 1
              ? CameraFit.bounds(bounds: LatLngBounds.fromPoints(points),
                  padding: const EdgeInsets.all(36), maxZoom: 15)
              : null,
        ),
        children: [
          TileLayer(urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
            userAgentPackageName: 'com.example.eden_frontend'),
          MarkerLayer(markers: [
            if (current != null)
              Marker(point: current, width: 36, height: 36,
                child: const Tooltip(message: 'Your location',
                  child: Icon(Icons.my_location, color: Colors.blue))),
            for (final job in pinned)
              Marker(
                point: LatLng(job.property.pin!.latitude, job.property.pin!.longitude),
                width: 48, height: 48,
                child: IconButton(
                  tooltip: job.service.label,
                  onPressed: () => _select(job.id, scroll: true),
                  icon: Icon(Icons.location_on,
                    size: _selectedId == job.id ? 36 : 28,
                    color: Colors.red.shade700),
                ),
              ),
          ]),
          const Align(alignment: Alignment.bottomRight,
            child: ColoredBox(color: Colors.white,
              child: Text('© OpenStreetMap contributors'))),
        ],
      );
    }
    return FutureBuilder<Map<String, dynamic>>(
      future: _config,
      builder: (context, config) {
        if (config.hasError) {
          return Center(
            child: TextButton(
              onPressed: () => setState(() => _config = _loadConfig()),
              child: const Text('Could not load map settings. Retry'),
            ),
          );
        }
        if (!config.hasData) {
          return const Center(child: CircularProgressIndicator());
        }
        return GoogleMarketplaceCanvas(
          key: ValueKey(_position?.timestamp),
          config: config.requireData,
          initialLocation: _position == null
              ? null
              : (
                  latitude: _position!.latitude,
                  longitude: _position!.longitude,
                ),
          selectedId: _selectedId == null ? null : 'job-$_selectedId',
          fitAllMarkers: _showAllPins,
          cameraRevision: _cameraRevision,
          markers: contractorJobMarkers(
            pinned,
            position: _position == null
                ? null
                : (
                    latitude: _position!.latitude,
                    longitude: _position!.longitude,
                  ),
          ),
          onSelected: (marker) {
            if (marker['bookingId'] case final int id)
              _select(id, scroll: true);
          },
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final jobs = _jobs;
    final selected = _selected;
    final text = Theme.of(context).textTheme;
    final money = NumberFormat.simpleCurrency(name: 'CAD');
    final desktop = EdenDesktopLayout.enabled(context);
    final header = Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Find your next job',
                    style: desktop ? text.titleLarge : text.headlineMedium,
                  ),
                  Text(
                    widget.available
                        ? 'One-time jobs · all cities and services'
                        : 'Offline · assigned jobs stay visible',
                    style: text.bodySmall,
                  ),
                ],
              ),
            ),
            Switch(
              value: widget.available,
              onChanged: widget.onAvailabilityChanged,
            ),
            IconButton(
              onPressed: widget.onRefresh,
              tooltip: 'Refresh jobs',
              icon: const Icon(Icons.refresh),
            ),
          ],
        );
    final tabs = SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: Row(
            children: [
              for (final tab in ContractorJobTab.values)
                Padding(
                  padding: const EdgeInsets.only(right: EdenSpacing.sm),
                  child: ChoiceChip(
                    label: Row(mainAxisSize:MainAxisSize.min,children:[Text(
                      '${switch (tab) {
                        ContractorJobTab.available => 'Available',
                        ContractorJobTab.active => 'Active',
                        ContractorJobTab.completed => 'Completed',
                        ContractorJobTab.cancelled => 'Cancelled',
                      }} (${contractorTabJobs(widget.jobs, tab, widget.available).length})',
                    ),if(contractorTabJobs(widget.jobs,tab,widget.available).any((job)=>job.hasUnreadAdminUpdate))const Padding(padding:EdgeInsets.only(left:EdenSpacing.sm),child:Icon(Icons.notification_important_outlined,color:EdenDarkColors.accent))]),
                    selected: _tab == tab,
                    selectedColor: desktop
                        ? null
                        : const Color(0xFF81D73F),
                    backgroundColor: desktop ? null : Colors.white,
                    showCheckmark: desktop ? null : false,
                    shape: desktop
                        ? null
                        : RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(12),
                          ),
                    side: desktop
                        ? null
                        : BorderSide(
                            color: _tab == tab
                                ? const Color(0xFF81D73F)
                                : const Color(0xFFE1E7DE),
                          ),
                    onSelected: (_) => setState(() {
                      _tab = tab;
                      _showAllPins = true;
                      _selectedId = null;
                      if (_scroll.hasClients) _scroll.jumpTo(0);
                    }),
                  ),
                ),
            ],
          ),
        );
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        header,
        AdminJobUpdatesBanner(jobs:widget.jobs,onOpen:widget.onOpen),
        const SizedBox(height:EdenSpacing.screen),
        if(desktop)...[
          tabs,
          const SizedBox(height:EdenSpacing.screen),
          Row(crossAxisAlignment:CrossAxisAlignment.start,children:[
            Expanded(flex:3,child:_mapPanel(jobs,selected,text)),
            const SizedBox(width:EdenSpacing.section),
            Expanded(flex:2,child:_cardsPanel(jobs,selected,text,money)),
          ]),
        ] else ...[
          _mapPanel(jobs,selected,text),
          Container(key:const Key('mobile-job-sheet'),padding:const EdgeInsets.all(16),decoration:BoxDecoration(color:EdenDarkColors.surface,borderRadius:const BorderRadius.vertical(top:Radius.circular(24)),border:Border.all(color:EdenDarkColors.outline)),child:Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
            GestureDetector(
              key: const Key('job-sheet-handle'),
              onVerticalDragStart: (_) => setState(() => _draggingSheet = true),
              onVerticalDragUpdate: (event) => _resizeSheet(event.delta.dy),
              onVerticalDragEnd: (_) => setState(() => _draggingSheet = false),
              onVerticalDragCancel: () => setState(() => _draggingSheet = false),
              child: Center(child: TextButton(
                onPressed: _toggleSheet,
                child: Text((_mobileMapHeight ?? _defaultMapHeight) > 170
                    ? 'Expand jobs' : 'Expand map'),
              )),
            ),
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Text('Your jobs', style: text.titleLarge),
            ),
            tabs,
            const SizedBox(height:16),
            _cardsPanel(jobs,selected,text,money),
          ])),
        ],
        if (selected != null) ...[
          const SizedBox(height: EdenSpacing.screen),
          if(selected.hasPendingAdminUpdate)...[AdminJobUpdateNotice(booking:selected),const SizedBox(height:EdenSpacing.screen)],
          PointerInterceptor(
            child: InkWell(
              key: const Key('selected-job-description'),
              onTap: () => widget.onOpen(selected),
              borderRadius: BorderRadius.circular(EdenRadius.card),
              child: EdenDesktopLayout.enabled(context)
                  ? ContractorJobDesktopPreview(
                      booking: selected,
                      onOpen: () => widget.onOpen(selected),
                    )
                  : GlassCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(selected.service.label, style: text.titleLarge),
                          const SizedBox(height: EdenSpacing.sm),
                          if (selected.customerName case final name?)
                            Text('Customer: $name'),
                          Text(selected.property.fullAddress),
                          const SizedBox(height: EdenSpacing.sm),
                          Text(selected.status.label, style: text.bodySmall),
                          const SizedBox(height: EdenSpacing.screen),
                          Text(
                            selected.amountLabel,
                            style: text.headlineMedium?.copyWith(
                              color: const Color(0xFF356B19),
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          ProjectRequestDetails(
                            answers: selected.project,
                            showPrivate: selected.status != JobStatus.searching,
                          ),
                          JobRequirements(selected),
                          if (selected.status != JobStatus.searching)
                            BookingMessageButton(
                              booking: selected,
                              contractor: true,
                            ),
                          const SizedBox(height: EdenSpacing.gap),
                          FilledButton.icon(
                            onPressed: () => widget.onOpen(selected),
                            icon: const Icon(Icons.arrow_forward),
                            label: const Text('View job details'),
                          ),
                        ],
                      ),
                    ),
            ),
          ),
        ],
      ],
    );
  }

  Widget _mapPanel(List<Booking> jobs, Booking? selected, TextTheme text) =>
      Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  _locating
                      ? 'Finding your location…'
                      : _locationMessage ??
                            'Your blue marker shows your current location.',
                  style: text.bodySmall,
                ),
              ),
              IconButton(
                onPressed: _locating ? null : () => _locate(),
                tooltip: 'Use my current location',
                icon: const Icon(Icons.my_location),
              ),
            ],
          ),
          ClipRRect(
            borderRadius: BorderRadius.circular(EdenRadius.card),
            child: AnimatedContainer(
              key: const Key('contractor-jobs-map'),
              duration: _draggingSheet ? Duration.zero : const Duration(milliseconds: 280),
              curve: Curves.easeOutCubic,
              height: EdenDesktopLayout.enabled(context)
                  ? (selected == null ? 430 : 500)
                  : _mobileMapHeight ?? _defaultMapHeight,
              color: EdenDarkColors.surface,
              child: _map(jobs),
            ),
          ),
          Padding(
            padding: const EdgeInsets.symmetric(vertical: EdenSpacing.sm),
            child: Row(
              children: [
                Expanded(
                  child: Text(
                    'Blue: you · Red: job locations',
                    style: text.bodySmall,
                  ),
                ),
                TextButton(
                  onPressed: jobs.any((job) => job.property.pin != null)
                      ? () => setState(() {
                          _selectedId = null;
                          _showAllPins = true;
                          _cameraRevision++;
                        })
                      : null,
                  child: const Text('Show job pins'),
                ),
              ],
            ),
          ),
        ],
      );
  Widget _cardsPanel(
    List<Booking> jobs,
    Booking? selected,
    TextTheme text,
    NumberFormat money,
  ) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      if (jobs.isEmpty)
        GlassCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Icon(Icons.work_outline),
              const SizedBox(height: EdenSpacing.gap),
              Text(
                _tab == ContractorJobTab.available && !widget.available
                    ? 'Turn on availability to see matching offers.'
                    : 'No ${_tab.name} jobs yet.',
              ),
              TextButton(
                onPressed: widget.onRefresh,
                child: const Text('Refresh jobs'),
              ),
            ],
          ),
        )
      else
        LayoutBuilder(
          builder: (context, constraints) {
            final desktop = EdenDesktopLayout.enabled(context);
            final width = desktop
                ? constraints.maxWidth
                : (constraints.maxWidth * .88).clamp(220.0, 360.0);
            final scale = MediaQuery.textScalerOf(context).scale(14) / 14;
            final cardHeight = 240 + (scale - 1).clamp(0.0, 2.0) * 180;
            _cardExtent = desktop
                ? cardHeight + EdenSpacing.gap
                : width + EdenSpacing.gap;
            return SizedBox(
              height: desktop ? (selected == null ? 530 : 600) : cardHeight,
              child: ListView.separated(
                controller: _scroll,
                scrollDirection: desktop ? Axis.vertical : Axis.horizontal,
                itemCount: jobs.length,
                separatorBuilder: (_, index) => const SizedBox(
                  width: EdenSpacing.gap,
                  height: EdenSpacing.gap,
                ),
                itemBuilder: (context, index) {
                  final job = jobs[index];
                  final highlighted = selected?.id == job.id;
                  return SizedBox(
                    width: width,
                    height: desktop ? cardHeight : null,
                    child: Semantics(
                      key: Key('job-card-${job.id}'),
                      button: true,
                      selected: highlighted,
                      child: AnimatedContainer(
                        duration: const Duration(milliseconds: 180),
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(EdenRadius.card),
                          border: Border.all(
                            color: highlighted || job.hasUnreadAdminUpdate
                                ? EdenDarkColors.accent
                                : EdenDarkColors.outline,
                            width: highlighted || job.hasUnreadAdminUpdate ? 2 : 1,
                          ),
                        ),
                        child: InkWell(
                          borderRadius: BorderRadius.circular(EdenRadius.card),
                          onTap: () => _select(job.id),
                          child: GlassCard(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    Expanded(
                                      child: Text(
                                        job.service.label,
                                        maxLines: 2,
                                        overflow: TextOverflow.ellipsis,
                                        style: text.titleMedium,
                                      ),
                                    ),
                                    if (job.hasUnreadMessages(true))
                                      const Tooltip(
                                        message: 'Unread messages',
                                        child: Icon(
                                          Icons.mark_chat_unread_outlined,
                                          color: EdenDarkColors.accent,
                                        ),
                                      ),
                                    if(job.hasUnreadAdminUpdate)const Tooltip(message:'Job updated by admin',child:Icon(Icons.notification_important_outlined,color:EdenDarkColors.accent)),
                                  ],
                                ),
                                const SizedBox(height: EdenSpacing.gap),
                                Text(
                                  job.property.fullAddress,
                                  maxLines: 2,
                                  overflow: TextOverflow.ellipsis,
                                ),
                                const SizedBox(height: EdenSpacing.sm),
                                Text(
                                  bookingDateLabel(job),
                                  style: text.bodySmall,
                                ),
                                const Spacer(),
                                Row(
                                  children: [
                                    Expanded(
                                      child: Text(
                                        job.isBudgetRequest || job.total == null
                                            ? job.amountLabel
                                            : '${money.format(job.total)} CAD',
                                        style: text.titleMedium,
                                      ),
                                    ),
                                    Icon(
                                      highlighted
                                          ? Icons.check_circle
                                          : Icons.arrow_forward,
                                      color: EdenDarkColors.accent,
                                    ),
                                  ],
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                    ),
                  );
                },
              ),
            );
          },
        ),
    ],
  );
}
