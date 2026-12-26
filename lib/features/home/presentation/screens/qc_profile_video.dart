import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:video_player/video_player.dart';

import 'qc_video_embed_native.dart'
    if (dart.library.js_interop) 'qc_video_embed_web.dart';

String? qcYoutubeId(String value) {
  final uri = Uri.tryParse(value);

  if (uri == null ||
      !['http', 'https'].contains(uri.scheme) ||
      uri.userInfo.isNotEmpty) {
    return null;
  }

  String? id;

  if (uri.host == 'youtu.be' && uri.pathSegments.isNotEmpty) {
    id = uri.pathSegments.first;
  } else if (const {
    'youtube.com',
    'www.youtube.com',
    'm.youtube.com',
    'music.youtube.com',
    'youtube-nocookie.com',
    'www.youtube-nocookie.com',
  }.contains(uri.host)) {
    if (uri.pathSegments.isNotEmpty) {
      final section = uri.pathSegments.first;

      if (section == 'watch') {
        id = uri.queryParameters['v'];
      } else if (const {'shorts', 'embed', 'live'}.contains(section) &&
          uri.pathSegments.length > 1) {
        id = uri.pathSegments[1];
      }
    }
  }

  return id != null && RegExp(r'^[A-Za-z0-9_-]{11}$').hasMatch(id) ? id : null;
}

String? qcDrivePreview(String value) {
  final uri = Uri.tryParse(value);

  if (uri == null ||
      uri.scheme != 'https' ||
      uri.host != 'drive.google.com' ||
      uri.userInfo.isNotEmpty ||
      uri.port != 443) {
    return null;
  }

  String? id;

  final match = RegExp(
    r'^/file/d/([A-Za-z0-9_-]+)(?:/(?:view|preview|edit))?/?$',
  ).firstMatch(uri.path);

  if (match != null) {
    id = match.group(1);
  } else if (uri.path == '/open' || uri.path == '/uc') {
    id = uri.queryParameters['id'];
  }

  if (id == null || !RegExp(r'^[A-Za-z0-9_-]{10,200}$').hasMatch(id)) {
    return null;
  }

  final key = uri.queryParameters['resourcekey'];

  if (key != null && !RegExp(r'^[A-Za-z0-9_-]{1,200}$').hasMatch(key)) {
    return null;
  }

  return Uri.https(
    'drive.google.com',
    '/file/d/$id/preview',
    key == null ? null : {'resourcekey': key},
  ).toString();
}

class QcProfileVideo extends StatefulWidget {
  final String source;
  final String thumbnail;
  final bool uploaded;
  final bool highlight;
  final bool initiallyPlaying;

  const QcProfileVideo({
    super.key,
    required this.source,
    this.thumbnail = '',
    this.uploaded = false,
    this.highlight = false,
    this.initiallyPlaying = false,
  });

  @override
  State<QcProfileVideo> createState() => _QcProfileVideoState();
}

class _QcProfileVideoState extends State<QcProfileVideo> {
  VideoPlayerController? controller;
  bool playing = false;
  bool failed = false;
  int generation = 0;

  @override
  void initState() {
    super.initState();

    if (widget.initiallyPlaying) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) start();
      });
    }
  }

  String? get embeddedSource {
    final id = qcYoutubeId(widget.source);

    if (id != null) {
      return 'https://www.youtube-nocookie.com/embed/$id?autoplay=1&playsinline=1';
    }

    return qcDrivePreview(widget.source);
  }

  Future<void> start() async {
    if (playing) return;

    final uri = Uri.tryParse(widget.source);

    if (uri == null ||
        uri.scheme != 'https' ||
        uri.host.isEmpty ||
        uri.userInfo.isNotEmpty) {
      setState(() {
        playing = true;
        failed = true;
      });
      return;
    }

    final token = ++generation;

    setState(() {
      playing = true;
      failed = false;
    });

    if (!widget.uploaded) return;

    try {
      final player = VideoPlayerController.networkUrl(uri);
      controller = player;

      await player.initialize();

      if (!mounted || token != generation) return;

      player.addListener(refresh);
      setState(() {});
      await player.play();
    } catch (_) {
      if (mounted && token == generation) {
        setState(() => failed = true);
      }
    }
  }

  void refresh() {
    if (mounted) setState(() {});
  }

  void releasePlayer() {
    generation++;
    final player = controller;
    controller = null;
    player?.removeListener(refresh);
    player?.dispose();
  }

  void close() {
    releasePlayer();

    setState(() {
      playing = false;
      failed = false;
    });
  }

  Future<void> openExternal() async {
    final uri = Uri.tryParse(widget.source);

    if (uri == null ||
        uri.scheme != 'https' ||
        uri.host.isEmpty ||
        uri.userInfo.isNotEmpty) {
      return;
    }

    try {
      final opened = await launchUrl(uri, mode: LaunchMode.externalApplication);

      if (!opened && mounted) {
        ScaffoldMessenger.maybeOf(
          context,
        )?.showSnackBar(const SnackBar(content: Text('Unable to open video.')));
      }
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.maybeOf(
          context,
        )?.showSnackBar(const SnackBar(content: Text('Unable to open video.')));
      }
    }
  }

  @override
  void didUpdateWidget(covariant QcProfileVideo oldWidget) {
    super.didUpdateWidget(oldWidget);

    if (oldWidget.source != widget.source) {
      releasePlayer();
      playing = false;
      failed = false;
    }
  }

  @override
  void dispose() {
    releasePlayer();
    super.dispose();
  }

  Widget poster() {
    return InkWell(
      onTap: start,
      child: Stack(
        fit: StackFit.expand,
        children: [
          if (widget.thumbnail.isNotEmpty)
            Image.network(
              widget.thumbnail,
              fit: BoxFit.cover,
              errorBuilder: (_, _, _) => const SizedBox.shrink(),
            ),
          const ColoredBox(color: Color(0x44000000)),
          Center(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Container(
                  width: 60,
                  height: 60,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: const Color(0x33000000),
                    border: Border.all(color: Colors.white, width: 2),
                  ),
                  child: const Icon(
                    Icons.play_arrow,
                    color: Colors.white,
                    size: 27,
                  ),
                ),
                const SizedBox(height: 12),
                Text(
                  widget.highlight ? 'Watch my Highlight Video' : 'Watch video',
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 17,
                    fontWeight: FontWeight.w500,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget uploadedPlayer() {
    final player = controller;

    if (failed || player?.value.hasError == true) {
      return const Center(
        child: Text('Video unavailable', style: TextStyle(color: Colors.white)),
      );
    }

    if (player == null || !player.value.isInitialized) {
      return const Center(child: CircularProgressIndicator());
    }

    return Stack(
      fit: StackFit.expand,
      children: [
        Center(
          child: AspectRatio(
            aspectRatio: player.value.aspectRatio,
            child: VideoPlayer(player),
          ),
        ),
        Center(
          child: IconButton(
            color: Colors.white,
            iconSize: 40,
            onPressed: () {
              if (player.value.isPlaying) {
                player.pause();
              } else {
                player.play();
              }
            },
            icon: Icon(
              player.value.isPlaying ? Icons.pause_circle : Icons.play_circle,
            ),
          ),
        ),
        Positioned(
          left: 8,
          right: 8,
          bottom: 4,
          child: VideoProgressIndicator(player, allowScrubbing: true),
        ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final embed = embeddedSource;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        AspectRatio(
          aspectRatio: 16 / 9,
          child: ColoredBox(
            color: const Color(0xff222222),
            child: !playing
                ? poster()
                : failed
                ? const Center(
                    child: Text(
                      'Video unavailable',
                      style: TextStyle(color: Colors.white),
                    ),
                  )
                : widget.uploaded
                ? uploadedPlayer()
                : embed != null
                ? qcEmbeddedVideo(embed)
                : Center(
                    child: TextButton(
                      onPressed: openExternal,
                      child: const Text('Open video ↗'),
                    ),
                  ),
          ),
        ),
        if (playing)
          Row(
            mainAxisAlignment: MainAxisAlignment.end,
            children: [
              TextButton(
                onPressed: openExternal,
                child: const Text('Open video ↗'),
              ),
              IconButton(
                tooltip: 'Close video',
                onPressed: close,
                icon: const Icon(Icons.close),
              ),
            ],
          ),
      ],
    );
  }
}
