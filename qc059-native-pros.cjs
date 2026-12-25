const fs=require('fs');
const assert=require('node:assert/strict');
const staged=new Map();

function edit(file,fn){
 const s=fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n');
 staged.set(file,fn(s));
}
function replace(s,a,b){
 assert.equal(s.split(a).length,2,'Anchor mismatch: '+a);
 return s.replace(a,b);
}

// Fix both Flutter profile warnings and API mapping.
for(const file of [
 'lib/features/home/presentation/screens/contractor_public_profile.dart',
 'customer_app/lib/features/home/presentation/screens/contractor_public_profile.dart'
]){
 edit(file,s=>{
  s=replace(s,
   "final stats = p['stats'] is Map ? p['stats'] as Map : {};",
   ''
  );
  s=replace(s,
   "if (_text(p['category']).isNotEmpty)",
   "if (_text(p['businessCategory']).isNotEmpty)"
  );
  s=replace(s,
   "_detail('Category', p['category']),",
   "_detail('Category', p['businessCategory']),"
  );
  return s;
 });
}

// Native customer professional discovery.
edit('customer_app/lib/features/home/presentation/screens/customer_pros.dart',s=>{
 s=replace(s,
  "title: 'Find a professional',",
  "title: 'Find Quality Pros',"
 );
 s=replace(s,
  "title: 'Professionals',",
  "title: names[_service] ?? 'Quality Pros',"
 );
 s=replace(s,
  "label: const Text('Location'),",
  "label: Text(_location.isEmpty ? 'Location' : _location),"
 );
 s=replace(s,
  "hintText: 'Search pros, services or projects',",
  "hintText: 'Search professionals',"
 );
 s=replace(s,
  "padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),",
  "padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),"
 );

 const start=s.indexOf('class _ProCard extends StatelessWidget');
 assert.ok(start>=0,'Missing native professional card');

 s=s.slice(0,start)+`
class _ProCard extends StatefulWidget {
  const _ProCard({
    super.key,
    required this.pro,
    required this.projects,
  });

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
      for (final project in widget.projects)
        _text(project['image']),
    }.where((id) => id.isNotEmpty).take(6).toList();

    final areas = _values(pro['areas']);
    final rating = num.tryParse(_text(pro['rating']));
    final category = _text(pro['category']);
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
                          url: '$profile/media/\${Uri.encodeComponent(images[index])}',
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
                            '$profile/logo',
                            fit: BoxFit.contain,
                            errorBuilder: (_, error, stack) =>
                              const Icon(Icons.business, color: Colors.grey),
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
                        '\${rating.toStringAsFixed(1)} (\${_text(pro['reviewCount'])} reviews)',
                        style: const TextStyle(fontSize: 13),
                      ),
                    ],
                  ),
                ],
                if (areas.isNotEmpty) ...[
                  const SizedBox(height: 12),
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Icon(Icons.location_on_outlined,
                        size: 18, color: Color(0xFF666666)),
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
                OutlinedButton(
                  onPressed: open,
                  style: OutlinedButton.styleFrom(
                    foregroundColor: const Color(0xFF222222),
                    minimumSize: const Size.fromHeight(40),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(3),
                    ),
                  ),
                  child: const Text('View profile'),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
`;
 return s;
});

// Website: carry the selected location into results.
edit('qualitycopilotwebsite/app/pros/page.tsx',s=>{
 s=replace(s,
  'const service = param(params.service);',
  'const service = param(params.service);\n  const area = param(params.area);'
 );
 s=replace(s,
  'key={`${results}:${service}`}',
  'key={`${results}:${service}:${area}`}'
 );
 s=replace(s,
  'initialService={service} />',
  'initialService={service} initialArea={area} />'
 );
 return s;
});

edit('qualitycopilotwebsite/components/mobile-pros.tsx',s=>{
 s=replace(s,
  'function Results({ services, professionals, initialService }:',
  'function Results({ services, professionals, initialService, initialArea }:'
 );
 s=replace(s,
  'professionals: Pro[] | null; initialService: string })',
  'professionals: Pro[] | null; initialService: string; initialArea: string })'
 );
 s=replace(s,
  "service: initialService, area: '',",
  "service: initialService, area: initialArea,"
 );
 s=replace(s,
  "if (!initialService || !currentDialog",
  "if (initialArea || !initialService || !currentDialog"
 );
 s=replace(s,
  '}, [initialService]);',
  '}, [initialService, initialArea]);'
 );
 s=replace(s,
  'export function MobilePros({ services, professionals, results, initialService }:',
  'export function MobilePros({ services, professionals, results, initialService, initialArea = "" }:'
 );
 s=replace(s,
  'results: boolean; initialService: string })',
  'results: boolean; initialService: string; initialArea?: string })'
 );
 s=replace(s,
  'initialService={initialService} />',
  'initialService={initialService} initialArea={initialArea} />'
 );
 return s;
});

for(const [file,content] of staged){
 fs.writeFileSync(file,content,'utf8');
 console.log('Updated '+file);
}