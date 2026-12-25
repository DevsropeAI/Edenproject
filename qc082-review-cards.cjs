const fs = require('fs');
const assert = require('assert');
const staged = new Map();

const root = 'lib/features/home/presentation/screens/';
const customer = 'customer_app/' + root;

const read = p => fs.readFileSync(p,'utf8').replace(/\r\n/g,'\n');

const expandable = `
class _QcExpandableReview extends StatefulWidget {
  const _QcExpandableReview({required this.text});
  final String text;

  @override
  State<_QcExpandableReview> createState() =>
      _QcExpandableReviewState();
}

class _QcExpandableReviewState extends State<_QcExpandableReview> {
  bool expanded = false;

  @override
  Widget build(BuildContext context) {
    const style = TextStyle(
      fontSize: 16,
      height: 1.45,
      color: Color(0xff222222),
    );

    return LayoutBuilder(
      builder: (context, constraints) {
        final painter = TextPainter(
          text: TextSpan(text: widget.text, style: style),
          textDirection: Directionality.of(context),
          textScaler: MediaQuery.textScalerOf(context),
          maxLines: 3,
        )..layout(maxWidth: constraints.maxWidth);

        final overflow = painter.didExceedMaxLines;
        painter.dispose();

        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              widget.text,
              style: style,
              maxLines: expanded ? null : 3,
              overflow: expanded
                  ? TextOverflow.visible
                  : TextOverflow.ellipsis,
            ),
            if (overflow)
              InkWell(
                onTap: () => setState(() => expanded = !expanded),
                child: Padding(
                  padding: const EdgeInsets.symmetric(vertical: 6),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        expanded ? 'Read Less' : 'Read More',
                        style: const TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      Icon(
                        expanded
                            ? Icons.keyboard_arrow_up
                            : Icons.keyboard_arrow_down,
                        size: 18,
                      ),
                    ],
                  ),
                ),
              ),
          ],
        );
      },
    );
  }
}

`;

for(const prefix of [root,customer]){
  const path = prefix + 'qc_profile_reviews.dart';
  let s = read(path);

  assert(s.includes('const Colors.white'),
    'Expected syntax error missing: '+path);

  s = s.replaceAll('const Colors.white','Colors.white');

  const boundary = s.indexOf('class _ReviewDialog extends');
  assert(boundary > 0);

  let ui = s.slice(0,boundary);
  const dialog = s.slice(boundary);

  ui = ui.replace(
    'foregroundColor: Colors.black54,',
    'foregroundColor: Colors.white,'
  );

  ui = ui.replace(
    'foregroundColor: Colors.black,\n',
    'foregroundColor: Colors.black,\n backgroundColor: const Color(0xfff7f7f7),\n'
  );

  const messagePattern =
    /Text\(\s*_text\(review\['message'\]\),\s*style: const TextStyle\([^)]*\),\s*\)/;

  assert(messagePattern.test(ui),'Review message anchor missing');

  ui = ui.replace(messagePattern,
    "_QcExpandableReview(text: _text(review['message']))"
  );

  const replyStart = ui.indexOf(
    "if (_text(review['businessReply']).isNotEmpty)"
  );

  assert(replyStart >= 0,'Reply anchor missing');

  const replyEnd = ui.indexOf(
    '\n              ],',
    replyStart
  );

  assert(replyEnd > replyStart,'Reply boundary missing');

  const reply = [
    "if (_text(review['businessReply']).isNotEmpty)",
    "  Padding(",
    "    padding: const EdgeInsets.only(top: 20),",
    "    child: Row(",
    "      crossAxisAlignment: CrossAxisAlignment.start,",
    "      children: [",
    "        CircleAvatar(",
    "          radius: 20,",
    "          backgroundColor: const Color(0xffeeeeee),",
    "          foregroundImage: slug.isNotEmpty",
    "              ? NetworkImage(",
    "                  const String.fromEnvironment(",
    "                    'EDEN_WEBSITE_URL',",
    "                    defaultValue: 'https://qualitycopilot.ca',",
    "                  ) + '/' + Uri.encodeComponent(slug) + '/logo',",
    "                )",
    "              : null,",
    "          onForegroundImageError: slug.isNotEmpty",
    "              ? (error, stackTrace) {}",
    "              : null,",
    "          child: Text(businessName.isEmpty",
    "              ? '?' : businessName.substring(0, 1).toUpperCase()),",
    "        ),",
    "        const SizedBox(width: 10),",
    "        Expanded(",
    "          child: Column(",
    "            crossAxisAlignment: CrossAxisAlignment.start,",
    "            children: [",
    "              Text(",
    "                'Comment from $businessName:',",
    "                style: const TextStyle(",
    "                  fontSize: 16,",
    "                  fontWeight: FontWeight.w600,",
    "                ),",
    "              ),",
    "              const SizedBox(height: 6),",
    "              _QcExpandableReview(",
    "                text: _text(review['businessReply']),",
    "              ),",
    "            ],",
    "          ),",
    "        ),",
    "      ],",
    "    ),",
    "  ),"
  ].join('\n');

  ui = ui.slice(0,replyStart) + reply + ui.slice(replyEnd);

  staged.set(path,ui + expandable + dialog);
}

// Website Ideas: open the complete category instead of
// opening an individual image immediately.

const collections =
  'qualitycopilotwebsite/components/contractor-collections.tsx';

let web = read(collections);

assert(web.includes('href={`${href}?media=${index + 1}`}'));

web = web.replace(
  'href={`${href}?media=${index + 1}`}',
  'href={href}'
);

web = web.replace(
  'items.slice(0, 4).map((item, index) => {',
  'items.slice(0, 4).map(item => {'
);

const heading =
  '<section className="cp-list-preview" aria-labelledby={`list-${category.id}`}>';

assert(web.includes(heading));

web = web.replace(
  heading,
  heading + '\n      <p className="qc-ideas-category-label">Ideas for you</p>'
);

staged.set(collections,web);

// Scope Ideas CSS to confirmed class names.

const css =
  'qualitycopilotwebsite/components/qc-ideas-v5.css';

staged.set(css,read(css)+`

.cp-list-preview .qc-ideas-category-label {
  color: #666;
  font-size: 12px;
  font-weight: 400;
  margin: 0 0 5px;
}

.cp-list-preview .cp-list-preview-tiles {
  gap: 2px;
  border-radius: 16px;
  overflow: hidden;
}

.cp-list-preview .cp-list-preview-tiles > a {
  aspect-ratio: 0.56;
  border-radius: 0;
}

.cp-list-preview .cp-section-heading h3 {
  font-size: 16px;
  font-weight: 600;
  line-height: 1.4;
}

.cp-list-preview {
  margin-bottom: 24px;
}

@media(min-width:768px) {
  .cp-list-preview .cp-list-preview-tiles > a {
    aspect-ratio: 0.85;
  }
}
`);

for(const [path,source] of staged){
  fs.writeFileSync(path,source);
  console.log('UPDATED:',path);
}