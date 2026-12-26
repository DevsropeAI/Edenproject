import 'package:flutter/material.dart';
import 'package:web/web.dart' as web;

Widget qcEmbeddedVideo(String source) {
  return HtmlElementView.fromTagName(
    tagName: 'iframe',
    onElementCreated: (Object element) {
      final frame = element as web.HTMLIFrameElement;
      frame.src = source;
      frame.style.width = '100%';
      frame.style.height = '100%';
      frame.style.border = '0';
      frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      frame.allowFullscreen = true;
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
    },
  );
}
