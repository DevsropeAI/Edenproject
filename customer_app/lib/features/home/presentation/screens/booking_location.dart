import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';
import 'package:latlong2/latlong.dart';

import '../../../../core/network/api_client.dart';
import '../../../auth/providers/auth_provider.dart';
import 'property_map.dart';
import 'google_marketplace_canvas.dart';
import '../../../../core/widgets/desktop_workspace.dart';

class ContractorLocationSharing extends ConsumerStatefulWidget {
  const ContractorLocationSharing({
    super.key,
    required this.bookingId,
    this.propertyPin,
  });

  final int bookingId;
  final LatLng? propertyPin;

  @override
  ConsumerState<ContractorLocationSharing> createState() =>
      _ContractorLocationSharingState();
}

class _ContractorLocationSharingState
    extends ConsumerState<ContractorLocationSharing>
    with
        WidgetsBindingObserver,
        AutomaticKeepAliveClientMixin<ContractorLocationSharing> {
  Timer? _timer;
  Future<void>? _pending;
  late final ApiClient _api;
  bool _sharing = false;
  bool _busy = false;
  bool _paused = false;
  bool _hasSharedLocation = false;
  String? _notice;
  LatLng? _sharedPosition;
  DateTime? _sharedAt;

  String get _path => '/bookings/${widget.bookingId}/location';

  @override
  bool get wantKeepAlive => true;

  @override
  void initState() {
    super.initState();
    _api = ref.read(apiClientProvider);
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _timer?.cancel();
    _sharing = false;
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    // A visible web tab can lose focus without being hidden.
    final paused =
        state != AppLifecycleState.resumed &&
        !(kIsWeb && state == AppLifecycleState.inactive);
    if (_paused == paused) return;
    setState(() => _paused = paused);
    if (!paused) _queueUpdate();
  }

  Future<void> _start() async {
    setState(() {
      _busy = true;
      _notice = null;
      _hasSharedLocation = false;
    });
    try {
      if (!kIsWeb) {
        var permission = await Geolocator.checkPermission();
        if (permission == LocationPermission.denied) {
          permission = await Geolocator.requestPermission();
        }
        if (!mounted) return;
        if (permission != LocationPermission.whileInUse &&
            permission != LocationPermission.always) {
          setState(() => _notice = 'Enable location access to start sharing.');
          return;
        }
      }
      setState(() => _sharing = true);
      _timer = Timer.periodic(
        const Duration(seconds: 5),
        (_) => _queueUpdate(),
      );
      _queueUpdate();
    } catch (_) {
      if (mounted)
        setState(() => _notice = 'Could not start location sharing.');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _queueUpdate() {
    if (!_sharing || _paused || _pending != null) return;
    _pending = _sendLocation().whenComplete(() => _pending = null);
  }

  Future<void> _sendLocation() async {
    try {
      final position = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.high,
          timeLimit: Duration(seconds: 12),
        ),
      );
      if (!mounted || !_sharing || _paused) return;
      await _api.post(
        _path,
        data: {'latitude': position.latitude, 'longitude': position.longitude},
      );
      if (mounted && _sharing) {
        setState(() {
          _hasSharedLocation = true;
          _sharedPosition = LatLng(position.latitude, position.longitude);
          _sharedAt = DateTime.now();
          _notice = 'Sharing your location with the customer.';
        });
      }
    } on PermissionDeniedException {
      if (mounted && _sharing) {
        if (!_hasSharedLocation) _timer?.cancel();
        setState(() {
          _sharing = _hasSharedLocation;
          _notice = _hasSharedLocation
              ? 'Location access is temporarily unavailable. Check browser permission. Quality Copilot will retry.'
              : 'Location permission was denied. Allow location access and try again.';
        });
      }
    } catch (_) {
      if (mounted && _sharing)
        setState(() => _notice = 'Location update failed. Retrying…');
    }
  }

  Future<void> _stop() async {
    _timer?.cancel();
    final path = _path;
    setState(() {
      _sharing = false;
      _busy = true;
      _notice = null;
    });
    try {
      await _pending;
      if (mounted) await _api.delete(path);
    } catch (_) {
      if (mounted)
        setState(() => _notice = 'Your last location will expire shortly.');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (_sharedPosition case final position?) ...[
          Text(
            _sharing && !_paused
                ? 'Your shared location'
                : 'Last shared location',
          ),
          const SizedBox(height: 8),
          SharedJourneyMap(position: position, destination: widget.propertyPin),
          const SizedBox(height: 8),
          Text(kIsWeb ? 'Blue: your shared position · Red: service destination' : 'Map shows your last shared position.'),
          if (_sharedAt case final time?)
            Text('Last sent: ${TimeOfDay.fromDateTime(time).format(context)}'),
          const SizedBox(height: 16),
        ],
        OutlinedButton.icon(
          onPressed: _busy ? null : (_sharing ? _stop : _start),
          style: EdenDesktopLayout.enabled(context)
              ? null
              : OutlinedButton.styleFrom(
                  minimumSize: const Size(double.infinity, 52),
                  foregroundColor: const Color(0xFF151B16),
                  backgroundColor: _sharing
                      ? Colors.white
                      : const Color(0xFF81D73F),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(14),
                  ),
                ),
          icon: const Icon(Icons.my_location),
          label: Text(
            _sharing ? 'Stop sharing location' : 'Share live location',
          ),
        ),
        Text(
          (_sharing && _paused
                  ? 'Location sharing is paused. Return to this screen to resume.'
                  : _notice) ??
              (_sharing
                  ? 'Getting your location…'
                  : 'Keep this screen open to share your location.'),
        ),
      ],
    );
  }
}

/// Displays already-uploaded GPS. It does not start another location stream.
class SharedJourneyMap extends StatefulWidget {
  const SharedJourneyMap({super.key, required this.position, this.destination,
    this.positionLabel = 'Your shared position', this.focusOnArrival = false});
  final LatLng position;
  final LatLng? destination;
  final String positionLabel;
  final bool focusOnArrival;
  @override
  State<SharedJourneyMap> createState() => _SharedJourneyMapState();
}

class _SharedJourneyMapState extends State<SharedJourneyMap> {
  late final Future<Map<String, dynamic>> _config = rootBundle
      .loadString('shared/map_markers.json')
      .then((value) => Map<String, dynamic>.from(jsonDecode(value) as Map));
  @override
  Widget build(BuildContext context) {
    if (!kIsWeb) {
      return PropertyMap(
        initial: widget.position,
        initialZoom: widget.focusOnArrival ? 16 : 14,
        followPin: !widget.focusOnArrival,
        destination: widget.focusOnArrival ? widget.destination : null,
      );
    }
    return SizedBox(
      height: 300,
      child: FutureBuilder<Map<String, dynamic>>(
        future: _config,
        builder: (context, snapshot) {
          if (snapshot.hasError)
            return const Center(
              child: Text(
                'Could not load the map. Location sharing can continue.',
              ),
            );
          if (!snapshot.hasData)
            return const Center(child: CircularProgressIndicator());
          return GoogleMarketplaceCanvas(
            config: snapshot.requireData,
            initialLocation: (latitude: widget.position.latitude, longitude: widget.position.longitude),
            initialZoom: widget.focusOnArrival ? 16 : null,
            onSelected: (_) {},
            markers: [
              {
                'id': 'self',
                'kind': 'contractor',
                'title': widget.positionLabel,
                'online': true,
                'latitude': widget.position.latitude,
                'longitude': widget.position.longitude,
              },
              if (widget.destination case final destination?)
                {
                  'id': 'destination',
                  'kind': 'active',
                  'title': 'Service destination',
                  'latitude': destination.latitude,
                  'longitude': destination.longitude,
                },
            ],
          );
        },
      ),
    );
  }
}

class CustomerTrackingMap extends ConsumerStatefulWidget {
  const CustomerTrackingMap({
    super.key,
    required this.bookingId,
    this.propertyPin,
  });
  final int bookingId;
  final LatLng? propertyPin;

  @override
  ConsumerState<CustomerTrackingMap> createState() =>
      _CustomerTrackingMapState();
}

class _CustomerTrackingMapState extends ConsumerState<CustomerTrackingMap> {
  Timer? _timer;
  LatLng? _location;
  bool _loading = false;
  bool _failed = false;
  bool _hasReceivedLocation = false;

  @override
  void initState() {
    super.initState();
    _timer = Timer.periodic(const Duration(seconds: 5), (_) => _refresh());
    unawaited(_refresh());
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  Future<void> _refresh() async {
    if (_loading) return;
    _loading = true;
    final id = widget.bookingId;
    try {
      final account = ref.read(activeAccountIdProvider);
      final result = await ref
          .read(apiClientProvider)
          .get('/bookings/$id/location');
      if (!mounted || account != ref.read(activeAccountIdProvider)) return;
      final value = result.data['location'] as Map?;
      setState(() {
        _failed = false;
        _location = value == null
            ? null
            : LatLng(
                (value['latitude'] as num).toDouble(),
                (value['longitude'] as num).toDouble(),
              );
        if (_location != null) _hasReceivedLocation = true;
      });
    } catch (_) {
      if (mounted)
        setState(() {
          _location = null;
          _failed = true;
        });
    } finally {
      _loading = false;
    }
  }

  @override
  Widget build(BuildContext context) {
    final location = _location;
    final mapCenter = location ?? widget.propertyPin;
    final status = switch ((location != null, _failed, _hasReceivedLocation)) {
      (true, _, _) => 'Live contractor location',
      (_, true, _) => 'Could not load live location. Retrying…',
      (_, _, true) => 'Live location paused. Waiting for a fresh update.',
      _ => 'Waiting for the contractor to share their location.',
    };
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (EdenDesktopLayout.enabled(context))
          Text(status)
        else
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: location != null
                  ? const Color(0xFFEAF6DF)
                  : const Color(0xFFFFF6DC),
              borderRadius: BorderRadius.circular(12),
            ),
            child: Row(
              children: [
                Icon(
                  location != null
                      ? Icons.location_on_outlined
                      : Icons.info_outline,
                  color: location != null
                      ? const Color(0xFF356B19)
                      : const Color(0xFF806000),
                ),
                const SizedBox(width: 10),
                Expanded(child: Text(status)),
              ],
            ),
          ),
        if (mapCenter != null) ...[
          const SizedBox(height: 8),
          if (location == null) const Text('Map shows the service property.'),
          if (location != null)
            SharedJourneyMap(
              position: location,
              destination: widget.propertyPin,
              positionLabel: 'Contractor location',
              focusOnArrival: true,
            )
          else PropertyMap(initial: mapCenter),
        ],
      ],
    );
  }
}
