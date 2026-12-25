const fs=require('fs');

const files=[
  'lib/features/home/presentation/screens/contractor_public_profile.dart',
  'customer_app/lib/features/home/presentation/screens/contractor_public_profile.dart'
];

const header=`
class QcProfileHeader extends StatefulWidget {
  const QcProfileHeader({
    super.key,
    required this.profile,
    required this.logo,
    required this.image,
    required this.open,
    required this.customer,
  });

  final Map<String,dynamic> profile;
  final Widget logo;
  final Widget Function(String) image;
  final Future<void> Function(String) open;
  final bool customer;

  @override
  State<QcProfileHeader> createState()=>_QcProfileHeaderState();
}

class _QcProfileHeaderState extends State<QcProfileHeader>{
  final PageController _coverController=PageController();
  int _index=0;
  bool _saved=false;

  Map<String,dynamic> get p=>widget.profile;
  String get slug=>_text(p['slug']);
  String get storageKey=>'qc-saved-professional:$slug';

  String get profileUrl {
    const site=String.fromEnvironment(
      'EDEN_WEBSITE_URL',
      defaultValue:'https://qualitycopilot.ca',
    );
    return '\${site.replaceAll(RegExp(r'/+$'),'')}/\${Uri.encodeComponent(slug)}';
  }

  @override
  void initState(){
    super.initState();
    _loadSaved();
  }

  Future<void> _loadSaved() async {
    final prefs=await SharedPreferences.getInstance();
    if(mounted)setState(()=>_saved=prefs.getBool(storageKey)??false);
  }

  Future<void> _save() async {
    final prefs=await SharedPreferences.getInstance();
    final next=!_saved;
    await prefs.setBool(storageKey,next);
    if(mounted)setState(()=>_saved=next);
  }

  Future<void> _share() async {
    await Clipboard.setData(ClipboardData(text:profileUrl));
    if(mounted){
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content:Text('Profile link copied.')),
      );
    }
  }

  @override
  void dispose(){
    _coverController.dispose();
    super.dispose();
  }

  Widget _action(IconData icon,String label,VoidCallback? tap){
    return Expanded(
      child:InkWell(
        onTap:tap,
        child:Padding(
          padding:const EdgeInsets.symmetric(vertical:12),
          child:Column(
            children:[
              Icon(icon,size:23,color:tap==null?Colors.black26:Colors.black54),
              const SizedBox(height:5),
              Text(label,style:TextStyle(
                fontSize:14,
                color:tap==null?Colors.black26:Colors.black54,
              )),
            ],
          ),
        ),
      ),
    );
  }

  void _move(int delta,int count){
    if(count<2)return;
    _coverController.animateToPage(
      (_index+delta+count)%count,
      duration:const Duration(milliseconds:250),
      curve:Curves.easeOut,
    );
  }

  Widget _arrow(IconData icon,VoidCallback tap){
    return Material(
      color:Colors.black38,
      shape:const CircleBorder(),
      child:InkWell(
        customBorder:const CircleBorder(),
        onTap:tap,
        child:SizedBox(
          width:30,height:30,
          child:Icon(icon,color:Colors.white,size:22),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context){
    final covers=_strings(p['coverImages']);
    final reviews=_records(p['reviews']);
    final ratings=reviews.map((r)=>r['rating'])
      .whereType<num>().where((r)=>r>=1&&r<=5).toList();
    final average=ratings.isEmpty?0.0:
      ratings.reduce((a,b)=>a+b)/ratings.length;
    final website=_text(p['website']);
    final address=_text(p['address']);

    return Column(
      crossAxisAlignment:CrossAxisAlignment.stretch,
      children:[
        LayoutBuilder(builder:(context,constraints){
          final height=(constraints.maxWidth+32)/(covers.isEmpty?3:3.85);
          return SizedBox(
            height:height+36,
            child:Stack(
              clipBehavior:Clip.none,
              alignment:Alignment.topCenter,
              children:[
                Positioned(
                  left:-16,right:-16,top:0,height:height,
                  child:covers.isEmpty
                    ?const ColoredBox(color:Color(0xFFF0F0F0))
                    :PageView.builder(
                      controller:_coverController,
                      itemCount:covers.length,
                      onPageChanged:(i)=>setState(()=>_index=i),
                      itemBuilder:(_,i)=>widget.image(covers[i]),
                    ),
                ),
                if(covers.length>1)...[
                  Positioned(
                    left:0,top:height/2-15,
                    child:_arrow(Icons.chevron_left,()=>_move(-1,covers.length)),
                  ),
                  Positioned(
                    right:0,top:height/2-15,
                    child:_arrow(Icons.chevron_right,()=>_move(1,covers.length)),
                  ),
                  Positioned(
                    left:0,top:height-15,
                    child:Row(children:List.generate(covers.length,(i)=>
                      Container(
                        margin:const EdgeInsets.only(right:4),
                        width:6,height:6,
                        decoration:BoxDecoration(
                          shape:BoxShape.circle,
                          color:i==_index?Colors.white:Colors.white54,
                        ),
                      ),
                    )),
                  ),
                ],
                Positioned(bottom:0,child:widget.logo),
              ],
            ),
          );
        }),
        const SizedBox(height:16),
        Text(
          _text(p['businessName']),
          textAlign:TextAlign.center,
          style:const TextStyle(
            fontSize:20,height:1.35,
            fontWeight:FontWeight.w600,
            letterSpacing:-.35,
            color:Color(0xFF222222),
          ),
        ),
        const SizedBox(height:5),
        Wrap(
          alignment:WrapAlignment.center,
          crossAxisAlignment:WrapCrossAlignment.center,
          spacing:5,
          children:[
            if(ratings.isNotEmpty)
              Text(average.toStringAsFixed(1),
                style:const TextStyle(color:Color(0xFFD6AD3C))),
            Row(
              mainAxisSize:MainAxisSize.min,
              children:List.generate(5,(i)=>Icon(
                Icons.star,
                size:16,
                color:i<average.round()
                  ?const Color(0xFFE3B83D)
                  :const Color(0xFFE8E2D3),
              )),
            ),
            Text('\${reviews.length} \${reviews.length==1?"Review":"Reviews"}',
              style:const TextStyle(fontSize:14,color:Color(0xFF858585))),
          ],
        ),
        if(address.isNotEmpty)...[
          const SizedBox(height:12),
          Text(address,textAlign:TextAlign.center,
            style:const TextStyle(fontSize:14,color:Color(0xFF808080))),
        ],
        const SizedBox(height:17),
        if(widget.customer)
          SizedBox(
            height:40,
            child:FilledButton.icon(
              style:FilledButton.styleFrom(
                backgroundColor:const Color(0xFF222222),
                foregroundColor:Colors.white,
                shape:RoundedRectangleBorder(
                  borderRadius:BorderRadius.circular(4),
                ),
              ),
              onPressed:()=>widget.open(profileUrl),
              icon:const Icon(Icons.mail_outline,size:18),
              label:const Text('Send Message',style:TextStyle(fontSize:16)),
            ),
          ),
        Row(
          children:[
            _action(_saved?Icons.favorite:Icons.favorite_border,
              _saved?'Saved':'Save',_save),
            _action(Icons.ios_share,'Share',_share),
            _action(Icons.language,'Website',
              website.isEmpty?null:()=>widget.open(website)),
          ],
        ),
        const Divider(height:1,color:Color(0xFFDDDDDD)),
      ],
    );
  }
}
`;

const highlight=`
  Widget _qcHighlight(){
    final videos=_records(p['videos']);
    final selected=_text(p['mainVideoId']);
    final matches=videos.where((v)=>
      selected.isNotEmpty&&_text(v['id'])==selected);
    if(matches.isEmpty)return const SizedBox.shrink();

    final video=matches.first;
    final file=_text(video['file']);
    final url=_text(video['url']);
    final source=file.isNotEmpty?_media(file):url;
    if(source.isEmpty)return const SizedBox.shrink();

    final thumbnail=_text(video['thumbnail']);
    final covers=_strings(p['coverImages']);
    String poster=thumbnail.isNotEmpty?_media(thumbnail):'';

    if(poster.isEmpty){
      final uri=Uri.tryParse(url);
      if(uri!=null){
        String? id;
        if(uri.host=='youtu.be'&&uri.pathSegments.isNotEmpty){
          id=uri.pathSegments.first;
        }else if(['youtube.com','www.youtube.com','m.youtube.com']
          .contains(uri.host)){
          id=uri.queryParameters['v'];
          if(id==null&&uri.pathSegments.length>1&&
            ['shorts','embed','live'].contains(uri.pathSegments.first)){
            id=uri.pathSegments[1];
          }
        }
        if(id!=null&&RegExp(r'^[A-Za-z0-9_-]{11}$').hasMatch(id)){
          poster='https://i.ytimg.com/vi/$id/hqdefault.jpg';
        }
      }
    }

    if(poster.isEmpty&&covers.isNotEmpty)poster=_media(covers.first);

    return Padding(
      padding:const EdgeInsets.symmetric(vertical:12),
      child:AspectRatio(
        aspectRatio:16/9,
        child:Material(
          color:const Color(0xFF222222),
          child:InkWell(
            onTap:()=>_open(source),
            child:Stack(
              fit:StackFit.expand,
              children:[
                if(poster.isNotEmpty)
                  Image.network(poster,fit:BoxFit.cover,
                    errorBuilder:(_,_,_)=>const SizedBox.shrink()),
                const ColoredBox(color:Color(0x44000000)),
                Center(
                  child:Column(
                    mainAxisSize:MainAxisSize.min,
                    children:[
                      Container(
                        width:60,height:60,
                        decoration:BoxDecoration(
                          shape:BoxShape.circle,
                          color:Colors.black26,
                          border:Border.all(color:Colors.white,width:2),
                        ),
                        child:const Icon(Icons.play_arrow,
                          size:36,color:Colors.white),
                      ),
                      const SizedBox(height:12),
                      const Text('Watch my Highlight Video',
                        style:TextStyle(
                          color:Colors.white,
                          fontSize:17,
                          fontWeight:FontWeight.w500,
                        )),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

`;

function replaceOnce(s,a,b){
  if(s.split(a).length!==2)throw Error('Expected one match: '+a);
  return s.replace(a,b);
}

const planned=[];

for(const file of files){
  let s=fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n');
  const customer=file.startsWith('customer_app/');

  s=replaceOnce(s,"import 'package:flutter/services.dart';",
    "import 'package:flutter/services.dart';\nimport 'package:shared_preferences/shared_preferences.dart';");

  const logoStart=s.indexOf('  Widget _logo() {');
  const logoEnd=s.indexOf('  @override\n  Widget build(BuildContext context)',logoStart);

  if(logoStart<0||logoEnd<0)throw Error('Logo boundaries missing: '+file);

  let logo=s.slice(logoStart,logoEnd)
    .replace(/width: (76|124),/,'width: 116,')
    .replace(/height: (76|124),/,'height: 116,')
    .replace('fit: BoxFit.cover,','fit: BoxFit.contain,')
    .replace('BorderRadius.circular(14)','BorderRadius.zero')
    .replace('color: _soft,','color: Colors.white,')
    .replace('width: 3)','width: 2)');

  s=s.slice(0,logoStart)+logo+highlight+s.slice(logoEnd);

  const buildStart=s.indexOf('  Widget build(BuildContext context)',logoStart+logo.length+highlight.length);
  if(buildStart<0)throw Error('Build missing: '+file);

  const headerStart=s.indexOf(
    customer?'                ClipRRect(':'                LayoutBuilder(',
    buildStart
  );

  const headerEnd=s.indexOf('                const SizedBox(height: 22),',headerStart);
  if(headerStart<0||headerEnd<0)throw Error('Header boundaries missing: '+file);

  s=s.slice(0,headerStart)+
    '                QcProfileHeader(\n'+
    '                  profile:p,\n'+
    '                  logo:_logo(),\n'+
    '                  image:(id)=>_image(id),\n'+
    '                  open:_open,\n'+
    '                  customer:'+customer+',\n'+
    '                ),\n'+
    s.slice(headerEnd+'                const SizedBox(height: 22),'.length);

  if(!customer){
    const start=s.indexOf('                for (final video\n',headerStart);
    const section=s.indexOf("_section('main-video', '', [",start);
    if(start<0||section<0)throw Error('Existing highlight missing');

    const tail=s.indexOf('\n                  ]),',section);
    if(tail<0)throw Error('Highlight end missing');

    s=s.slice(0,start)+'                _qcHighlight(),'+
      s.slice(tail+'\n                  ]),'.length);
  }else{
    const marker='                const Divider(height: 1, color: _line),';
    const at=s.indexOf(marker,headerStart);
    if(at<0)throw Error('Customer tabs divider missing');
    s=s.slice(0,at)+marker+'\n                _qcHighlight(),'+
      s.slice(at+marker.length);
  }

  const build=s.indexOf('  Widget build(BuildContext context)',logoStart+logo.length+highlight.length);
  const before=s.slice(0,build);
  let after=s.slice(build);

  after=after.replace("    final covers = _strings(p['coverImages']);\n",'');
  if(customer){
    after=after.replace("    final stats = p['stats'] is Map ? p['stats'] as Map : {};\n",'');
  }else{
    after=after.replace(/    final ratings = reviews\n[\s\S]*?ratings\.length;\n/,'');
  }

  s=before+after;
  s=s.replace(
    "      if (_text(p['about']).isNotEmpty) 'about': 'About Us',\n      'projects': 'Projects',",
    "      'projects': 'Projects',\n      if (_text(p['about']).isNotEmpty) 'about': 'About Us',"
  );

  s+='\n'+header+'\n';
  planned.push([file,s]);
}

for(const [file,s] of planned){
  fs.writeFileSync(file,s);
  console.log('Updated '+file);
}