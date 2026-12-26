import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';

Widget qcEmbeddedVideo(String source) {
  return _NativeVideo(source: source);
}

class _NativeVideo extends StatefulWidget {
  final String source;

  const _NativeVideo({required this.source});

  @override
  State<_NativeVideo> createState() => _NativeVideoState();
}

class _NativeVideoState extends State<_NativeVideo> {
  WebViewController? controller;
  bool failed = false;

  @override
  void initState() {
    super.initState();

    if (defaultTargetPlatform != TargetPlatform.android &&
        defaultTargetPlatform != TargetPlatform.iOS &&
        defaultTargetPlatform != TargetPlatform.macOS) {
      failed = true;
      return;
    }

    initialize();
  }

  Future<void> initialize() async {
    try {
      final player = WebViewController();

      await player.setJavaScriptMode(JavaScriptMode.unrestricted);
      await player.setBackgroundColor(Colors.black);

      await player.setNavigationDelegate(
        NavigationDelegate(
          onNavigationRequest: (request) {
            final uri = Uri.tryParse(request.url);

            const allowedHosts = {
              'www.youtube-nocookie.com',
              'www.youtube.com',
              'youtube.com',
              'drive.google.com',
            };

            if (uri == null ||
                uri.scheme != 'https' ||
                uri.userInfo.isNotEmpty ||
                !allowedHosts.contains(uri.host)) {
              return NavigationDecision.prevent;
            }

            return NavigationDecision.navigate;
          },
          onWebResourceError: (error) {
            if (error.isForMainFrame == true && mounted) {
              setState(() => failed = true);
            }
          },
        ),
      );

      if (!mounted) return;

      setState(() => controller = player);

      await player.loadRequest(Uri.parse(widget.source));
    } catch (_) {
      if (mounted) {
        setState(() => failed = true);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    if (failed) {
      return const Center(
        child: Text(
          'Use Open video to watch externally.',
          textAlign: TextAlign.center,
          style: TextStyle(color: Colors.white),
        ),
      );
    }

    if (controller == null) {
      return const Center(child: CircularProgressIndicator());
    }

    return WebViewWidget(controller: controller!);
  }
}
