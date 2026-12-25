const fs = require('fs');
const assert = require('node:assert/strict');

const admin = 'admin/app/contractors/[id]/showcase-editor.js';
const customer = 'customer_app/lib/features/home/presentation/screens/contractor_public_profile.dart';
const contractor = 'lib/features/home/presentation/screens/contractor_public_profile.dart';

const changes = new Map();

function read(path) {
  const original = fs.readFileSync(path, 'utf8');
  return {
    path,
    original,
    text: original.replace(/\r\n/g, '\n')
  };
}

function replace(file, before, after) {
  assert.equal(file.text.split(before).length, 2, 'Anchor mismatch: ' + file.path + ' / ' + before.slice(0,100));
  file.text = file.text.replace(before, after);
}

function stage(file) {
  changes.set(file.path, file);
}

const a = read(admin);

assert(!a.text.includes('function MainProfileVideo('));

const videoComponent = `
function MainProfileVideo({data,contractorId,request,refresh,run,busy,setError,setMessage,onSelected}){
  const selected=data.profile?.mainVideoId||'';
  const current=(data.videos??[]).find(video=>video.id===selected);
  const [url,setUrl]=useState(current?.videoUrl??'');
  const [thumbnail,setThumbnail]=useState(()=>existingItems(contractorId,data.media??[],'video_thumbnail',selected||null));
  const [choice,setChoice]=useState(selected);
  const pending=useRef(null);

  function resetThumbnail(items){
    thumbnail.forEach(item=>{if(item.file)URL.revokeObjectURL(item.url);});
    setThumbnail(items);
  }

  async function assign(id){
    const latest=await request('getSection',null,{section:'profile'});
    await request('profile',null,{...latest.profile,mainVideoId:id});
    onSelected(id);
    const next=await refresh();
    if((next.profile?.mainVideoId||'')!==id){
      throw Error('Main video assignment could not be verified.');
    }
    setChoice(id);
    return next;
  }

  async function saveLink(){
    await run(async()=>{
      const value=url.trim();
      let parsed;
      try{
        parsed=new URL(value);
      }catch{
        throw Error('Enter a valid YouTube or Google Drive URL.');
      }
      const hosts=['youtube.com','www.youtube.com','m.youtube.com','youtu.be','drive.google.com'];
      if(parsed.protocol!=='https:'||!hosts.includes(parsed.hostname)||parsed.username||parsed.password){
        throw Error('Use an HTTPS YouTube or Google Drive video link.');
      }

      const latest=await request('getSection',null,{section:'profile'});
      const existing=(latest.videos??[]).find(video=>video.videoUrl===value);

      if(!pending.current||pending.current.url!==value){
        pending.current={url:value,id:crypto.randomUUID()};
      }

      const result=existing
        ?{id:existing.id}
        :await request('save:videos',null,{
          title:'Main Profile Video',
          videoUrl:value,
          importId:pending.current.id
        });

      if(!result?.id)throw Error('Video creation was not confirmed.');

      const original=(latest.media??[])
        .filter(item=>item.ownerType==='video_thumbnail'&&item.ownerId===result.id)
        .map(item=>item.id);

      const items=thumbnail.filter(item=>item.file||original.includes(item.id));

      if(items.length||result.id===selected){
        await commitMedia({
          request,
          contractorId,
          ownerType:'video_thumbnail',
          ownerId:result.id,
          original,
          items,
          single:true,
          onProgress:setMessage
        });
      }

      const next=await assign(result.id);
      setThumbnail(existingItems(contractorId,next.media??[],'video_thumbnail',result.id));
      pending.current=null;
      setMessage('Main profile video saved.');
    });
  }

  async function selectExisting(){
    await run(async()=>{
      const next=await assign(choice);
      const video=(next.videos??[]).find(item=>item.id===choice);
      setUrl(video?.videoUrl??'');
      resetThumbnail(existingItems(contractorId,next.media??[],'video_thumbnail',choice||null));
      pending.current=null;
      setMessage('Main profile video updated.');
    });
  }

  async function remove(){
    await run(async()=>{
      await assign('');
      setUrl('');
      resetThumbnail([]);
      pending.current=null;
      setMessage('Main video removed. Original video preserved.');
    });
  }

  return (
    <section style={{padding:18,border:'1px solid #dce2e9',borderRadius:10,marginBottom:20}}>
      <h3 style={{marginTop:0}}>Main Profile Video</h3>
      <p>Add a highlight video directly to the public profile.</p>
      <fieldset disabled={busy} style={{border:0,padding:0,margin:0,minWidth:0}}>
        <label>
          YouTube or Google Drive URL
          <input
            type="url"
            value={url}
            maxLength={500}
            placeholder="https://"
            onChange={event=>setUrl(event.target.value)}
            style={{display:'block',width:'100%',padding:12,marginTop:8}}
          />
        </label>
        <p className={ui.hint}>
          Use a public or unlisted YouTube video, or a Google Drive video shared with anyone who has the link.
        </p>
        <MediaField
          label="Video thumbnail (optional)"
          hint="JPEG, PNG or WebP, up to 2 MB."
          single
          items={thumbnail}
          onChange={setThumbnail}
          disabled={busy}
          onError={setError}
        />
        <div className={ui.actions}>
          <button type="button" className="button-primary" disabled={busy||!url.trim()} onClick={saveLink}>
            Save Main Video
          </button>
          {selected&&(
            <button type="button" disabled={busy} onClick={remove}>
              Remove Video
            </button>
          )}
        </div>
        <hr style={{margin:'20px 0'}}/>
        <label>
          Or choose an existing video
          <select value={choice} onChange={event=>setChoice(event.target.value)}
            style={{display:'block',width:'100%',padding:12,marginTop:8}}>
            <option value="">No main profile video</option>
            {(data.videos??[]).map(video=>(
              <option key={video.id} value={video.id}>{video.title}</option>
            ))}
          </select>
        </label>
        <button type="button" disabled={busy||choice===selected} onClick={selectExisting}>
          Apply Selection
        </button>
      </fieldset>
    </section>
  );
}

`;

const start = a.text.indexOf("            <section style={{padding:'18px',border:'1px solid #dce2e9'");
const end = a.text.indexOf('            </section>',start);

assert(start>=0 && end>start);
assert(a.text.slice(start,end).includes('Main Profile Video'));

a.text=a.text.slice(0,start)+a.text.slice(end+'            </section>\n'.length);

replace(a,
  'export default function ShowcaseEditor(',
  videoComponent+'export default function ShowcaseEditor('
);

replace(a,
  '          <form onSubmit={event=>{event.preventDefault();saveProfile(true);}}>',
  "          <MainProfileVideo key={contractorId} {...shared} onSelected={id=>set('mainVideoId',id)}/>\n"+
  '          <form onSubmit={event=>{event.preventDefault();saveProfile(true);}}>'
);

stage(a);

const messageDialog = `
class _QcMessageDialog extends ConsumerStatefulWidget {
  const _QcMessageDialog({required this.slug, required this.businessName});

  final String slug;
  final String businessName;

  @override
  ConsumerState<_QcMessageDialog> createState() => _QcMessageDialogState();
}

class _QcMessageDialogState extends ConsumerState<_QcMessageDialog> {
  final _form = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _phone = TextEditingController();
  final _message = TextEditingController();

  bool _sending = false;
  String? _error;

  Future<void> _submit() async {
    if (_sending || !_form.currentState!.validate()) return;

    setState(() {
      _sending = true;
      _error = null;
    });

    try {
      final response = await ref.read(apiClientProvider).post(
        '/public-contractors/\${Uri.encodeComponent(widget.slug)}/messages',
        data: {
          'name': _name.text.trim(),
          'email': _email.text.trim(),
          'phone': _phone.text.trim(),
          'message': _message.text.trim(),
        },
      );

      if (response.data is! Map || response.data['success'] != true) {
        throw StateError('Message not confirmed');
      }

      if (mounted) Navigator.of(context).pop(true);
    } catch (_) {
      if (mounted) {
        setState(() {
          _sending = false;
          _error = 'Could not send your message. Please try again later.';
        });
      }
    }
  }

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _phone.dispose();
    _message.dispose();
    super.dispose();
  }

  Widget _field(
    TextEditingController controller,
    String label,
    int limit, {
    bool requiredField = true,
    int lines = 1,
    TextInputType? keyboard,
  }) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: TextFormField(
        controller: controller,
        enabled: !_sending,
        maxLength: limit,
        maxLines: lines,
        keyboardType: keyboard,
        decoration: InputDecoration(
          labelText: label,
          border: const OutlineInputBorder(),
          counterText: '',
        ),
        validator: (value) {
          final text = value?.trim() ?? '';
          if (requiredField && text.isEmpty) return 'Required';
          if (label == 'Email' &&
              (!text.contains('@') || !text.contains('.'))) {
            return 'Enter a valid email';
          }
          return null;
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: !_sending,
      child: AlertDialog(
        backgroundColor: Colors.white,
        title: Text('Message \${widget.businessName}'),
        content: SizedBox(
          width: 440,
          child: SingleChildScrollView(
            child: Form(
              key: _form,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  _field(_name, 'Name', 120),
                  _field(_email, 'Email', 254,
                    keyboard: TextInputType.emailAddress),
                  _field(_phone, 'Phone (optional)', 35,
                    requiredField: false,
                    keyboard: TextInputType.phone),
                  _field(_message, 'Message', 5000, lines: 5),
                  if (_error != null)
                    Text(_error!, style: const TextStyle(color: Colors.red)),
                ],
              ),
            ),
          ),
        ),
        actions: [
          TextButton(
            onPressed: _sending ? null : () => Navigator.of(context).pop(),
            child: const Text('Cancel'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: Colors.black,
              foregroundColor: Colors.white,
            ),
            onPressed: _sending ? null : _submit,
            child: Text(_sending ? 'Sending...' : 'Send Message'),
          ),
        ],
      ),
    );
  }
}

`;

const c = read(customer);

replace(c,
  'class QcProfileHeader extends StatefulWidget {',
  messageDialog+'class QcProfileHeader extends StatefulWidget {'
);

replace(c,
  'onPressed: () => widget.open(profileUrl),',
  `onPressed: slug.isEmpty ? null : () async {
                final sent = await showDialog<bool>(
                  context: context,
                  barrierDismissible: false,
                  builder: (_) => _QcMessageDialog(
                    slug: slug,
                    businessName: _text(p['businessName']),
                  ),
                );
                if (sent == true && mounted) {
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(content: Text('Message sent successfully.')),
                  );
                }
              },`
);

replace(c,
  'child: _ProfilePage(profile: profile),',
  'child: _ProfilePage(profile: profile, isOwner: false),'
);

replace(c,
  ': _ProfilePage(profile: profile),',
  ': _ProfilePage(profile: profile, isOwner: true),'
);

replace(c,
  'const _ProfilePage({required this.profile});',
  'const _ProfilePage({required this.profile, required this.isOwner});\n  final bool isOwner;'
);

replace(c,
  'customer: true,',
  'customer: !widget.isOwner,'
);

replace(c,
  `            _action(
              _saved ? Icons.favorite : Icons.favorite_border,
              _saved ? 'Saved' : 'Save',
              _save,
            ),`,
  `            if (widget.customer)
              _action(
                _saved ? Icons.favorite : Icons.favorite_border,
                _saved ? 'Saved' : 'Save',
                _save,
              ),`
);

const r = read(contractor);

function updateTabs(file) {
  const header = file.text.indexOf('                QcProfileHeader(');
  assert(header>=0);

  const start=file.text.indexOf('                SingleChildScrollView(',header);
  const end=file.text.indexOf('                _qcHighlight(),',start);

  assert(start>header && end>start);
  assert(file.text.slice(start,end).includes('sections.entries'));
  assert(file.text.slice(start,end).includes('Scrollable.ensureVisible'));

  const tabs = `                Container(
                  height: 53,
                  decoration: const BoxDecoration(
                    color: Colors.white,
                    border: Border(
                      top: BorderSide(color: Color(0xFFE5E5E5)),
                      bottom: BorderSide(color: Color(0xFFE5E5E5)),
                    ),
                  ),
                  child: SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    child: Row(
                      children: [
                        for (final section in sections.entries)
                          InkWell(
                            onTap: () {
                              setState(() => _qcActiveSection = section.key);
                              final target = _keys[section.key]?.currentContext;
                              if (target != null) {
                                Scrollable.ensureVisible(
                                  target,
                                  duration: const Duration(milliseconds: 300),
                                  curve: Curves.easeInOut,
                                );
                              }
                            },
                            child: Container(
                              alignment: Alignment.center,
                              padding: const EdgeInsets.symmetric(horizontal: 16),
                              decoration: BoxDecoration(
                                border: Border(
                                  bottom: BorderSide(
                                    width: 3,
                                    color: _qcActiveSection == section.key
                                        ? Colors.black
                                        : Colors.transparent,
                                  ),
                                ),
                              ),
                              child: Text(
                                section.value,
                                style: TextStyle(
                                  fontSize: 16,
                                  color: Colors.black,
                                  fontWeight: _qcActiveSection == section.key
                                      ? FontWeight.w600
                                      : FontWeight.w400,
                                ),
                              ),
                            ),
                          ),
                      ],
                    ),
                  ),
                ),
`;

  file.text=file.text.slice(0,start)+tabs+file.text.slice(end);

  const stateAnchor='final _keys = <String, GlobalKey>{};';

  replace(file,stateAnchor,
    stateAnchor+"\n  String _qcActiveSection = 'projects';"
  );
}

updateTabs(c);
updateTabs(r);

stage(c);
stage(r);

// All anchors must pass before any source file is written.
for(const file of changes.values()){
  const output=file.original.includes('\r\n')
    ?file.text.replace(/\n/g,'\r\n')
    :file.text;
  fs.writeFileSync(file.path,output);
  console.log('Updated: '+file.path);
}

console.log('QC-047 source patch completed.');