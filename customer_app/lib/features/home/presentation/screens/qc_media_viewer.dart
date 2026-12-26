import 'package:flutter/material.dart';

import 'qc_profile_video.dart';

class QcMediaViewer extends StatefulWidget {
  final String title;
  final List<String> images;
  final List<String> videos;
  final int initialIndex;
  final List<String> imageCaptions;

  const QcMediaViewer({
    super.key,
    required this.title,
    required this.images,
    required this.videos,
    this.initialIndex = 0,
    this.imageCaptions = const [],
  });

  @override
  State<QcMediaViewer> createState() => _QcMediaViewerState();
}

class _QcMediaViewerState extends State<QcMediaViewer> {
  late int index;

  final TransformationController _zoom = TransformationController();

  final Set<int> _activePointers = <int>{};
  Offset? _swipeStart;
  bool _swipeAllowed = false;

  void _pointerDown(PointerDownEvent event) {
    _activePointers.add(event.pointer);

    if (_activePointers.length == 1) {
      _swipeStart = event.position;
      _swipeAllowed = _zoom.value.getMaxScaleOnAxis() <= 1.01;
    } else {
      _swipeAllowed = false;
    }
  }

  void _pointerUp(PointerUpEvent event) {
    final start = _swipeStart;
    final allowed =
        _swipeAllowed &&
        _activePointers.length == 1 &&
        _zoom.value.getMaxScaleOnAxis() <= 1.01;

    _activePointers.remove(event.pointer);

    if (_activePointers.isEmpty) {
      _swipeStart = null;
      _swipeAllowed = false;
    }

    if (!allowed || start == null) return;

    final delta = event.position - start;

    if (delta.dx.abs() >= 65 && delta.dx.abs() > delta.dy.abs() * 1.5) {
      select(index + (delta.dx < 0 ? 1 : -1));
    }
  }

  void _pointerCancel(PointerCancelEvent event) {
    _activePointers.remove(event.pointer);
    _swipeAllowed = false;
    _swipeStart = null;
  }

  @override
  void dispose() {
    _zoom.dispose();
    super.dispose();
  }

  String _videoPoster(String source) {
    final id = qcYoutubeId(source);

    if (id != null) {
      return 'https://i.ytimg.com/vi/$id/hqdefault.jpg';
    }

    final preview = qcDrivePreview(source);
    if (preview == null) return '';

    final uri = Uri.parse(preview);
    if (uri.pathSegments.length < 3) return '';

    final resourceKey = uri.queryParameters['resourcekey'];

    return Uri.https('drive.google.com', '/thumbnail', {
      'id': uri.pathSegments[2],
      'sz': 'w800',
      if (resourceKey != null) 'resourcekey': resourceKey,
    }).toString();
  }

  int get total => widget.images.length + widget.videos.length;

  bool get isVideo => index >= widget.images.length;

  @override
  void initState() {
    super.initState();

    index = total == 0 ? 0 : widget.initialIndex.clamp(0, total - 1).toInt();
  }

  void select(int value) {
    if (value < 0 || value >= total || value == index) return;

    _zoom.value = Matrix4.identity();
    _activePointers.clear();
    _swipeStart = null;
    _swipeAllowed = false;

    setState(() => index = value);
  }

  Widget thumbnail(int item) {
    final video = item >= widget.images.length;

    final source = video
        ? widget.videos[item - widget.images.length]
        : widget.images[item];

    final poster = video ? _videoPoster(source) : source;

    return GestureDetector(
      onTap: () => select(item),
      child: Container(
        width: 72,
        height: 56,
        margin: const EdgeInsets.only(right: 8),
        decoration: BoxDecoration(
          color: const Color(0xff333333),
          border: Border.all(
            color: item == index ? Colors.white : Colors.transparent,
            width: 2,
          ),
          borderRadius: BorderRadius.circular(4),
        ),
        clipBehavior: Clip.antiAlias,
        child: Stack(
          fit: StackFit.expand,
          children: [
            if (poster.isNotEmpty)
              Image.network(
                poster,
                fit: BoxFit.cover,
                errorBuilder: (_, _, _) => const SizedBox.shrink(),
              ),
            if (video)
              const Center(
                child: Icon(Icons.play_circle_fill, color: Colors.white),
              ),
          ],
        ),
      ),
    );
  }

  Widget media() {
    if (total == 0) {
      return const Center(
        child: Text(
          'No media available',
          style: TextStyle(color: Colors.white),
        ),
      );
    }

    if (isVideo) {
      final source = widget.videos[index - widget.images.length];

      return Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 1000),
          child: SingleChildScrollView(
            child: QcProfileVideo(
              key: ValueKey(source),
              source: source,
              uploaded:
                  qcYoutubeId(source) == null && qcDrivePreview(source) == null,
              initiallyPlaying: true,
            ),
          ),
        ),
      );
    }

    return Listener(
      behavior: HitTestBehavior.opaque,
      onPointerDown: _pointerDown,
      onPointerUp: _pointerUp,
      onPointerCancel: _pointerCancel,
      child: InteractiveViewer(
        key: ValueKey(index),
        transformationController: _zoom,
        minScale: 1,
        maxScale: 5,
        child: Center(
          child: Image.network(
            widget.images[index],
            fit: BoxFit.contain,
            errorBuilder: (_, _, _) => const Icon(
              Icons.broken_image_outlined,
              color: Colors.white,
              size: 48,
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Dialog.fullscreen(
      backgroundColor: const Color(0xff111111),
      child: SafeArea(
        child: Column(
          children: [
            Row(
              children: [
                Expanded(
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Text(
                      widget.title,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 16,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ),
                if (total > 0)
                  Text(
                    '${index + 1} / $total',
                    style: const TextStyle(color: Colors.white70),
                  ),
                IconButton(
                  tooltip: 'Close gallery',
                  color: Colors.white,
                  onPressed: () => Navigator.pop(context),
                  icon: const Icon(Icons.close),
                ),
              ],
            ),
            Expanded(
              child: Row(
                children: [
                  IconButton(
                    tooltip: 'Previous',
                    color: Colors.white,
                    disabledColor: Colors.white24,
                    onPressed: index > 0 ? () => select(index - 1) : null,
                    icon: const Icon(Icons.chevron_left),
                  ),
                  Expanded(child: media()),
                  IconButton(
                    tooltip: 'Next',
                    color: Colors.white,
                    disabledColor: Colors.white24,
                    onPressed: index + 1 < total
                        ? () => select(index + 1)
                        : null,
                    icon: const Icon(Icons.chevron_right),
                  ),
                ],
              ),
            ),
            if (total > 0 &&
                !isVideo &&
                index < widget.imageCaptions.length &&
                widget.imageCaptions[index].isNotEmpty)
              Padding(
                padding: const EdgeInsets.all(12),
                child: Text(
                  widget.imageCaptions[index],
                  textAlign: TextAlign.center,
                  style: const TextStyle(color: Colors.white, fontSize: 14),
                ),
              ),
            if (total > 1)
              SizedBox(
                height: 80,
                child: ListView.builder(
                  scrollDirection: Axis.horizontal,
                  padding: const EdgeInsets.all(12),
                  itemCount: total,
                  itemBuilder: (_, item) => thumbnail(item),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
