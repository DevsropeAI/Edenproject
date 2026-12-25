const fs=require('fs');
const assert=require('assert');

const page='qualitycopilotwebsite/app/[slug]/page.tsx';
const css='qualitycopilotwebsite/components/profile-sections-v4.css';

const files=[
  'lib/features/home/presentation/screens/qc_profile_reviews.dart',
  'customer_app/lib/features/home/presentation/screens/qc_profile_reviews.dart'
];

const updates=new Map();

function replaceOnce(source,anchor,value){
  assert.equal(
    source.split(anchor).length-1,
    1,
    'Missing or duplicate anchor: '+anchor
  );
  return source.replace(anchor,value);
}

let source=fs.readFileSync(page,'utf8');

source="import {QcReviewLike} from '@/components/qc-review-like';\n"+source;

source=replaceOnce(
  source,
  '<QcReviewText text={review.message}/>',
  '<QcReviewText text={review.message}/>\n'+
  '          <QcReviewLike slug={c.slug} id={review.id} initialCount={review.likeCount}/>'
);

updates.set(page,source);

updates.set(css,fs.readFileSync(css,'utf8')+`

/* QC095: review helpfulness controls */
.qc-review-like {
  margin: 15px 0 4px;
  color: #666;
}
.qc-review-like > button {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 5px 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 14px;
  cursor: pointer;
}
.qc-review-like > button span {
  text-decoration: underline;
}
.qc-review-like > button[aria-pressed="true"] {
  color: #007e6d;
}
.qc-review-like > button:disabled {
  opacity: .55;
}
.qc-review-like small {
  display: block;
  margin-top: 8px;
}
.qc-like-signin {
  margin-top: 12px;
  padding: 16px;
  border: 1px solid #ddd;
  border-radius: 6px;
}
.qc-like-signin input {
  width: 100%;
  box-sizing: border-box;
}
`);

const widget=String.raw`

class _QcReviewLike extends ConsumerStatefulWidget {
  const _QcReviewLike({
    super.key,
    required this.slug,
    required this.reviewId,
    required this.initialCount,
  });

  final String slug;
  final String reviewId;
  final int initialCount;

  @override
  ConsumerState<_QcReviewLike> createState() => _QcReviewLikeState();
}

class _QcReviewLikeState extends ConsumerState<_QcReviewLike> {
  late int count;
  bool liked = false;
  bool busy = false;

  String get endpoint =>
      '/public-contractors/' +
      Uri.encodeComponent(widget.slug) +
      '/reviews/' +
      Uri.encodeComponent(widget.reviewId) +
      '/like';

  @override
  void initState() {
    super.initState();
    count = widget.initialCount;
    Future.microtask(load);
  }

  void apply(dynamic data) {
    if (!mounted || data is! Map) return;
    setState(() {
      if (data['likeCount'] is num) {
        count = (data['likeCount'] as num).toInt();
      }
      if (data['liked'] is bool) {
        liked = data['liked'] as bool;
      }
    });
  }

  Future<void> load() async {
    if (!mounted) return;
    try {
      final response = await ref.read(apiClientProvider).get(endpoint);
      if (!busy) apply(response.data);
    } catch (_) {
      // Keep the public count if viewer state is unavailable.
    }
  }

  Future<void> toggle() async {
    if (busy) return;
    setState(() => busy = true);

    try {
      final response = await ref.read(apiClientProvider).post(
        endpoint,
        data: {'liked': !liked},
      );
      apply(response.data);
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Unable to update like. Sign in or try again.',
          ),
        ),
      );
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final color = liked
        ? const Color(0xff007e6d)
        : Colors.black54;

    return Padding(
      padding: const EdgeInsets.only(top: 10),
      child: Align(
        alignment: Alignment.centerLeft,
        child: TextButton.icon(
          onPressed: busy ? null : toggle,
          style: TextButton.styleFrom(
            foregroundColor: color,
            padding: EdgeInsets.zero,
            alignment: Alignment.centerLeft,
          ),
          icon: Icon(
            liked ? Icons.thumb_up : Icons.thumb_up_outlined,
            size: 19,
          ),
          label: Text(
            (liked ? 'Liked' : 'Like') +
                (count > 0 ? ' (' + count.toString() + ')' : ''),
            style: const TextStyle(
              fontSize: 14,
              decoration: TextDecoration.underline,
            ),
          ),
        ),
      ),
    );
  }
}
`;

for(const file of files){
  let text=fs.readFileSync(file,'utf8');

  assert(!text.includes('class _QcReviewLike '));

  text=replaceOnce(
    text,
    "_QcExpandableReview(text: _text(review['message'])),",
    "_QcExpandableReview(text: _text(review['message'])),\n"+
    "                if (_text(review['id']).isNotEmpty)\n"+
    "                  _QcReviewLike(\n"+
    "                    key: ValueKey(slug + _text(review['id'])),\n"+
    "                    slug: slug,\n"+
    "                    reviewId: _text(review['id']),\n"+
    "                    initialCount: int.tryParse(_text(review['likeCount'])) ?? 0,\n"+
    "                  ),"
  );

  updates.set(file,text+widget);
}

for(const [file,content] of updates){
  fs.writeFileSync(file,content);
  console.log('UPDATED: '+file);
}