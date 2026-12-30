'use client';

import {useCallback,useEffect,useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {showcaseAction} from '../../showcase-actions';
import {Carousel,CoverSettings,MediaField,commitMedia,existingItems,mediaUrl,uploadShowcaseFile} from './showcase-media';
import ServicePicker from './service-picker';
import ui from './showcase.module.css';
import PublicProfileLink from '../public-profile-link';
import ReviewsSection from './reviews-section';
import EngagementSection from './engagement-section';
import ShowcaseImport from './showcase-import';
import ListCategories from './list-categories';

export const showcaseSections=[
  ['profile','Profile information'],
  ['projects','Projects'],
  ['list-categories','List categories'],
  ['videos','Videos'],
  ['business','Business details'],
  ['services','Services provided'],
  ['areas','Areas served'],
  ['credentials','Credentials'],
  ['awards','Quality Pro Awards'],
  ['reviews','Reviews'],
  ['ideabooks','Ideabooks'],
  ['summary','Calculated information']
];

// [key,label,type,maxLength,required]
// media: [ownerType,label,kind,single]
const entityConfigs={
  projects:{
    singular:'project',
    intro:'Each project has a name, a cover image, a photo gallery and optional videos.',
    fields:[['name','Project name','text',180,true],['tags','Tags','tags',1050,false],
      ['youtubeUrls','YouTube links','textarea',2400,false],
      ['driveVideoUrls','Google Drive video links','textarea',6000,false]],
    media:[
      ['project_cover','Project cover image','image',true],
      ['project_image','Project images','image',false],
      ['project_video','Project videos (optional)','video',false]
    ],
    title:item=>item.name,
    thumb:['project_cover','project_image']
  },
  videos:{
    singular:'video',
    intro:'Upload a video file or paste a YouTube or Google Drive link, and add a thumbnail.',
    fields:[['title','Video title','text',180,true],['videoUrl','Video URL','url',500,false]],
    media:[
      ['video_file','Video upload','video',true],
      ['video_thumbnail','Video thumbnail','image',true]
    ],
    title:item=>item.title,
    detail:item=>item.videoUrl,
    thumb:['video_thumbnail']
  },
  awards:{
    singular:'award',
    intro:'Manage official Quality Pro Awards displayed on the public contractor profile.',
    fields:[['name','Award name','text',180,true]],
    media:[['award_image','Award image','image',true]],
    title:item=>item.name,
    thumb:['award_image']
  },
  credentials:{
    singular:'credential',
    intro:'Licences, certifications and professional memberships.',
    fields:[['name','Credential name','text',180,true]],
    media:[['credential_badge','Credential / badge image','image',true]],
    title:item=>item.name,
    thumb:['credential_badge']
  },
  ideabooks:{
    singular:'ideabook',
    intro:'Curated collections of images. The image count is calculated automatically.',
    fields:[['name','Ideabook name','text',180,true]],
    media:[
      ['ideabook_cover','Cover image','image',true],
      ['ideabook_image','Images','image',false]
    ],
    title:item=>item.name,
    detail:item=>item.imageCount+' image'+(item.imageCount===1?'':'s'),
    thumb:['ideabook_cover','ideabook_image']
  }
};

function NamesSection({title,intro,label,placeholder,initial,save,busy}){
  const [items,setItems]=useState(initial);
  const [draft,setDraft]=useState('');
  const dirty=JSON.stringify(items)!==JSON.stringify(initial);
  const move=(index,delta)=>{
    const next=[...items];
    [next[index],next[index+delta]]=[next[index+delta],next[index]];
    setItems(next);
  };
  function add(event){
    event?.preventDefault();
    const name=draft.trim();
    if(!name)return;
    if(!items.some(item=>item.toLowerCase()===name.toLowerCase()))setItems([...items,name]);
    setDraft('');
  }
  return (
    <section className={ui.panel}>
      <header className={ui.panelHeader}>
        <div><h2>{title}</h2><p>{intro}</p></div>
        <span className={ui.count}>{items.length}</span>
      </header>
      <div className={ui.addRow}>
        <label>{label}
          <input value={draft} maxLength={160} placeholder={placeholder}
            onChange={event=>setDraft(event.target.value)}
            onKeyDown={event=>{if(event.key==='Enter')add(event);}}/>
        </label>
        <button type="button" className="button-secondary" disabled={busy||!draft.trim()} onClick={add}>Add</button>
      </div>
      {!items.length&&<p className={ui.empty}>Nothing added yet.</p>}
      <ol className={ui.nameList}>
        {items.map((item,index)=>(
          <li key={index}>
            <input aria-label={label+' '+(index+1)} value={item} maxLength={160}
              onChange={event=>setItems(items.map((value,i)=>i===index?event.target.value:value))}/>
            <button type="button" aria-label="Move up" disabled={busy||index===0} onClick={()=>move(index,-1)}>↑</button>
            <button type="button" aria-label="Move down" disabled={busy||index===items.length-1} onClick={()=>move(index,1)}>↓</button>
            <button type="button" disabled={busy} onClick={()=>setItems(items.filter((_,i)=>i!==index))}>Remove</button>
          </li>
        ))}
      </ol>
      <div className={ui.actions}>
        <button type="button" className="button-primary" disabled={busy||!dirty}
          onClick={()=>save(items.map(item=>item.trim()).filter(Boolean))}>
          Save {title.toLowerCase()}
        </button>
        {dirty&&<small className={ui.unsaved}>Unsaved changes</small>}
      </div>
    </section>
  );
}

function EntitySection({kind,title,data,contractorId,request,refresh,run,busy,setError,setMessage}){
  const config=entityConfigs[kind];
  const items=data[kind];
  const [editing,setEditing]=useState(null);

  function open(item=null){
    const media={};
    for(const [type] of config.media){
      media[type]=item?existingItems(contractorId,data.media,type,item.id):[];
    }
    const values={};
    for(const [key,,type] of config.fields){
      values[key]=type==='tags'?(item?.tags??[]).join(', '):item?.[key]??'';
    }
    if(kind==='projects')values.youtubeUrls=(item?.youtubeIds??[]).map(id=>'https://www.youtube.com/watch?v='+id).join('\n');
    if(kind==='projects')values.driveVideoUrls=(item?.driveVideoUrls??[]).join('\n');
    setEditing({id:item?.id??null,values:item?values:{...values,...config.blank?.()},media});
    setError('');setMessage('');
  }

  const setValue=(key,value)=>setEditing(previous=>({
    ...previous,
    values:{...previous.values,[key]:value}
  }));

  async function save(event){
    event.preventDefault();
    const draft=editing;
    await run(async()=>{
      try{
        const values=kind==='projects'
          ? {...draft.values,tags:draft.values.tags.split(',').map(tag=>tag.trim()).filter(Boolean),
            youtubeUrls:draft.values.youtubeUrls.split(/\r?\n/).map(url=>url.trim()).filter(Boolean),
            driveVideoUrls:draft.values.driveVideoUrls.split(/\r?\n/).map(url=>url.trim()).filter(Boolean)}
          : draft.values;
        const result=await request('save:'+kind,draft.id,values);
        draft.id=draft.id??result.id;
        for(const [type,,,single] of config.media){
          await commitMedia({
            request,contractorId,ownerType:type,ownerId:draft.id,single,
            original:data.media.filter(item=>item.ownerType===type&&item.ownerId===draft.id).map(item=>item.id),
            items:draft.media[type],photoTitles:type==='project_cover'||type==='project_image',onProgress:setMessage
          });
        }
        await refresh();
        setEditing(null);
        setMessage(config.singular[0].toUpperCase()+config.singular.slice(1)+' saved.');
      }catch(error){
        // Keep the draft (now linked to the saved record) so a retry
        // updates instead of duplicating.
        setEditing({...draft});
        await refresh().catch(()=>{});
        throw error;
      }
    });
  }

  async function remove(item){
    if(!window.confirm('Delete this '+config.singular+' and all of its files?'))return;
    await run(async()=>{
      await request('delete:'+kind,item.id);
      await refresh();
      setMessage(config.singular[0].toUpperCase()+config.singular.slice(1)+' deleted.');
    });
  }

  async function move(index,delta){
    const ids=items.map(item=>item.id);
    [ids[index],ids[index+delta]]=[ids[index+delta],ids[index]];
    await run(async()=>{
      await request('reorder',null,{kind,ids});
      await refresh();
    });
  }

  function thumbnail(item){
    for(const type of config.thumb??[]){
      const found=data.media
        .filter(media=>media.ownerType===type&&media.ownerId===item.id&&media.mediaType==='image')
        .sort((a,b)=>a.sortOrder-b.sortOrder)[0];
      if(found)return mediaUrl(contractorId,found.id)+'&preview=1';
    }
    return null;
  }

  function field([key,label,type,max,required]){
    const value=editing.values[key];
    const props={
      value:value??'',required,maxLength:max||undefined,
      onChange:event=>setValue(key,event.target.value)
    };
    if(type==='tags')return <label key={key} className={ui.full}>Tags (optional)
      <input type="text" placeholder="Driveway, Walkway, Interlocking" {...props}/>
      <small className={ui.hint}>Separate up to 25 tags with commas (40 characters per tag).</small>
    </label>;
    if(type==='textarea'){
      return <label key={key} className={ui.full}>{label}{!required&&' (optional)'}
        <textarea rows={4} {...props}/>
        {key==='youtubeUrls'&&<small className={ui.hint}>Add up to 12 YouTube videos per project, one link per line. Use public or unlisted videos with embedding enabled.</small>}
        {key==='driveVideoUrls'&&<small className={ui.hint}>Add up to 12 Google Drive video files, one link per line. In Drive, set General access to Anyone with the link and Viewer.</small>}
        {max>0&&<small className={ui.hint}>{String(value??'').length} / {max}</small>}</label>;
    }
    return <label key={key}>{label}{!required&&type!=='date'&&' (optional)'}
      <input type={type==='url'?'url':type==='date'?'date':'text'}
        placeholder={type==='url'?'https://':undefined} {...props}/></label>;
  }

  if(editing){
    const imageCount=kind==='ideabooks'?editing.media.ideabook_image.length:null;
    return (
      <section className={ui.panel}>
        <header className={ui.panelHeader}>
          <div>
            <h2>{editing.id?'Edit '+config.singular:'Add '+config.singular}</h2>
            <p>Images and videos preview here and are uploaded when you save.</p>
          </div>
          {imageCount!==null&&<span className={ui.count} title="Calculated automatically">{imageCount} image{imageCount===1?'':'s'}</span>}
        </header>
        <form onSubmit={save}>
          <fieldset className={ui.form} disabled={busy}>
            {config.fields.map(field)}
            {config.media.map(([type,label,kindOfMedia,single])=>(
              <div key={type} className={ui.full}>
                <MediaField label={label} kind={kindOfMedia} single={single} photoTitles={type==='project_cover'||type==='project_image'}
                  items={editing.media[type]} disabled={busy} onError={setError}
                  onChange={next=>setEditing(previous=>({...previous,media:{...previous.media,[type]:next}}))}/>
              </div>
            ))}
          </fieldset>
          <div className={ui.actions}>
            <button type="submit" className="button-primary" disabled={busy}>
              {busy?'Saving...':'Save '+config.singular}
            </button>
            <button type="button" className="button-secondary" disabled={busy} onClick={()=>setEditing(null)}>Cancel</button>
          </div>
        </form>
      </section>
    );
  }

  return (
    <section className={ui.panel}>
      <header className={ui.panelHeader}>
        <div><h2>{title}</h2><p>{config.intro}</p></div>
        <button type="button" className="button-primary" disabled={busy} onClick={()=>open()}>+ Add {config.singular}</button>
      </header>
      {!items.length&&<p className={ui.empty}>No {config.singular}s yet.</p>}
      <ul className={ui.cards}>
        {items.map((item,index)=>{
          const thumb=thumbnail(item);
          const counts=config.media.filter(([,,,single])=>!single).map(([type,label])=>{
            const n=data.media.filter(media=>media.ownerType===type&&media.ownerId===item.id).length;
            return n+' '+label.replace(' (optional)','').toLowerCase();
          });
          return (
            <li key={item.id} className={ui.card}>
              {thumb?<img src={thumb} alt="" loading="lazy"/>:<div className={ui.noThumb} aria-hidden="true">{config.singular[0].toUpperCase()}</div>}
              <div className={ui.cardBody}>
                <strong>{config.title(item)}</strong>
                {config.detail&&<small className={ui.clamp}>{config.detail(item)}</small>}
                {counts.length>0&&<small>{counts.join(' · ')}</small>}
              </div>
              <div className={ui.cardActions}>
                <button type="button" aria-label="Move up" disabled={busy||index===0} onClick={()=>move(index,-1)}>↑</button>
                <button type="button" aria-label="Move down" disabled={busy||index===items.length-1} onClick={()=>move(index,1)}>↓</button>
                <button type="button" disabled={busy} onClick={()=>open(item)}>Edit</button>
                <button type="button" disabled={busy} onClick={()=>remove(item)}>Delete</button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Publication({contractorId,identity,refresh,run,busy,setMessage,publicSiteUrl}){
  const [published,setPublished]=useState(identity?.published??false);
  const [showPhone,setShowPhone]=useState(identity?.showPhone??false);
  const [showAddress,setShowAddress]=useState(identity?.showAddress??false);
  const [confirmed,setConfirmed]=useState(false);
  async function save(){
    await run(async()=>{
      const result=await showcaseAction(contractorId,'publication',null,{
        published,showPhone,showAddress,confirmPublication:confirmed
      });
      if(!result.ok)throw Error(result.message);
      await refresh();
      setMessage('Publication settings saved.');
    });
  }
  return (
    <section className={ui.panel}>
      <header className={ui.panelHeader}>
        <div><h2>Publication</h2>
          <p>{identity?<>{identity.published?'Published — visible on the website':'Not published yet — tick “Publish” to make it visible'}</>
            :'The profile address is created from the business name when the profile is saved.'}</p>
        </div>
      </header>
      {identity&&<PublicProfileLink slug={identity.slug} published={identity.published} baseUrl={publicSiteUrl}/>}
      <div className={ui.checks}>
        <label><input type="checkbox" checked={published} onChange={event=>setPublished(event.target.checked)}/>Publish this business profile</label>
        <label><input type="checkbox" checked={showPhone} onChange={event=>setShowPhone(event.target.checked)}/>Show phone number publicly</label>
        <label><input type="checkbox" checked={showAddress} onChange={event=>setShowAddress(event.target.checked)}/>Show business address publicly</label>
        {published&&<label><input type="checkbox" checked={confirmed} onChange={event=>setConfirmed(event.target.checked)}/>I confirm we are authorised to publish this business.</label>}
      </div>
      <div className={ui.actions}>
        <button type="button" className="button-primary" disabled={busy} onClick={save}>Save publication settings</button>
      </div>
    </section>
  );
}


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

export default function ShowcaseEditor({contractorId,initialData,section='all',onBusyChange,publicSiteUrl='',loadSections=false}){
  const router=useRouter();
  const inFlight=useRef(false);
  const [tab,setTab]=useState('profile');
  const active=section==='all'?tab:section;
  const [loadedData,setData]=useState(initialData??null);
  const [loadedSection,setLoadedSection]=useState('profile');
  const data=loadSections&&active!==loadedSection?null:loadedData;
  const [profile,setProfile]=useState(()=>initialData?{
    ...initialData.profile,otherSocialLinks:initialData.profile.otherSocialLinks??[],
    mainServiceIds:initialData.mainServices?.selected??[]
  }:null);
  const [logo,setLogo]=useState(()=>initialData?.hasLogo?[{key:'logo',id:'logo',kind:'image',url:mediaUrl(contractorId,'logo')}]:[]);
  const [covers,setCovers]=useState(()=>existingItems(contractorId,initialData?.media??[],'cover_photo'));
  const [loadAttempt,setLoadAttempt]=useState(0);
  const [logoVersion,setLogoVersion]=useState(0);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [message,setMessage]=useState('');

  const request=useCallback(async(action,id=null,body={})=>{
    const result=await showcaseAction(contractorId,action,id,body);
    if(!result.ok)throw Error(result.message);
    return result.data;
  },[contractorId]);

  const read=useCallback(()=>loadSections
    ?request('getSection',null,{section:active==='messages'?'profile':active})
    :request('get'),[active,loadSections,request]);

  const load=useCallback((next,version)=>{
    setData(next);
    setProfile({
      ...next.profile,
      otherSocialLinks:next.profile.otherSocialLinks??[],
      mainServiceIds:next.mainServices?.selected??[]
    });
    setLogo(next.hasLogo?[{key:'logo-'+version,id:'logo',kind:'image',url:mediaUrl(contractorId,'logo')+'&v='+version}]:[]);
    setCovers(existingItems(contractorId,next.media,'cover_photo'));
  },[contractorId]);

  // Refreshes lists and counts without discarding unsaved profile edits.
  const refresh=useCallback(async()=>{
    const next=await read();
    setData(next);
    return next;
  },[read]);

  useEffect(()=>{
    if(!loadSections||active===loadedSection)return;
    let alive=true;
    read().then(next=>{
      if(!alive)return;
      setData(next);
      setLoadedSection(active);
    }).catch(failure=>{if(alive)setError(failure.message||'Could not load this section.');});
    return ()=>{alive=false;};
  },[active,loadedSection,loadSections,read,loadAttempt]);

  async function refreshImportedMedia(){
    const next=await refresh();
    const known=new Set(data.media.map(item=>item.id));
    const newCovers=existingItems(contractorId,next.media,'cover_photo').filter(item=>!known.has(item.id));
    if(newCovers.length)setCovers(items=>[...items,...newCovers.filter(cover=>!items.some(item=>item.id===cover.id))]);
    if(next.hasLogo&&!data.hasLogo){
      setLogo(items=>items.length?items:[{key:'logo',id:'logo',kind:'image',url:mediaUrl(contractorId,'logo')}]);
    }
  }

  useEffect(()=>{
    if(initialData)return;
    let alive=true;
    showcaseAction(contractorId,'get').then(result=>{
      if(!alive)return;
      if(result.ok)load(result.data,0);
      else setError(result.message);
    }).catch(()=>{if(alive)setError('Could not load the contractor showcase.');});
    return ()=>{alive=false;};
  },[contractorId,initialData,load,loadAttempt]);

  useEffect(()=>{
    onBusyChange?.(busy);
    return ()=>onBusyChange?.(false);
  },[busy,onBusyChange]);

  async function run(work){
    if(inFlight.current)return;
    inFlight.current=true;
    setBusy(true);setError('');setMessage('');
    try{await work();}
    catch(failure){setMessage('');setError(failure.message||'Could not save changes.');}
    finally{inFlight.current=false;setBusy(false);}
  }

  const set=(key,value)=>setProfile(previous=>({...previous,[key]:value}));

  async function saveProfile(withMedia){
    await run(async()=>{
      // Main services are edited only in Profile information.
      const {mainServiceIds,coverMode,...details}=profile;
      if(withMedia&&!mainServiceIds.length&&data.mainServices?.selected?.length)throw Error('Choose at least one main service.');
      await request('profile',null,withMedia&&mainServiceIds.length?{...details,mainServiceIds}:details);
      if(withMedia){
        const newLogo=logo.find(item=>item.file);
        if(newLogo){
          setMessage('Uploading logo...');
          try{await uploadShowcaseFile({request,item:newLogo,ownerType:'logo'});}
          catch(error){throw Error('Could not upload the business logo. '+error.message);}
          const url=mediaUrl(contractorId,'logo')+'&v='+Date.now();
          URL.revokeObjectURL(newLogo.url);
          setLogo([{key:url,id:'logo',kind:'image',url}]);
        }
        await commitMedia({
          request,ownerType:'cover_photo',ownerId:null,single:false,
          original:data.media.filter(item=>item.ownerType==='cover_photo').map(item=>item.id),
          items:covers,onProgress:setMessage,contractorId
        });
        const latest=await request('getSection',null,{section:'profile'});
        await request('profile',null,{
          ...latest.profile,
          coverMode:coverMode==='photo'?'photo':'slider'
        });
      }
      const next=await read();
      if(withMedia){
        if(next.profile.coverMode!==(coverMode==='photo'?'photo':'slider')){
          throw Error('The cover display type could not be verified.');
        }
        const saved=existingItems(contractorId,next.media,'cover_photo');
        if(saved.length!==covers.length||saved.some((item,index)=>item.id!==covers[index].id)){
          throw Error('The saved cover photos could not be verified. Save again to retry.');
        }
      }
      const version=logoVersion+1;
      setLogoVersion(version);
      load(next,version);
      router.refresh();
      setMessage(withMedia?'Profile information saved.':'Business details saved.');
    });
  }

  async function saveNames(kind,names){
    await run(async()=>{
      await request(kind,null,{names});
      await refresh();
      setMessage(kind==='services'?'Services saved.':'Areas saved.');
    });
  }

  const text=(key,label,{max=500,type='text',required=false,full=false,placeholder}={})=>(
    <label key={key} className={full?ui.full:undefined}>{label}{!required&&' (optional)'}
      <input type={type} value={profile[key]??''} maxLength={max} required={required}
        placeholder={placeholder??(type==='url'?'https://':undefined)}
        onChange={event=>set(key,event.target.value)}/>
    </label>
  );

  const shared={data,contractorId,request,refresh,run,busy,setError,setMessage};

  return (
    <div className={ui.editor}>
      {section!=='all'&&section!=='summary'&&data?.publicProfile&&<PublicProfileLink slug={data.publicProfile.slug} published={data.publicProfile.published} baseUrl={publicSiteUrl}/>}
      {section==='all'&&(
        <nav className={ui.tabs} aria-label="Contractor profile sections">
          {[...showcaseSections,['messages','Messages']].map(([key,label])=>(
            <button key={key} type="button" disabled={busy} aria-pressed={active===key} onClick={()=>{setTab(key);setError('');setMessage('');}}>{label}</button>
          ))}
        </nav>
      )}
      {(!data||!['profile','business','reviews'].includes(active))&&error&&<p role="alert" className={ui.error}>{error}</p>}
      {!data&&error&&<button type="button" onClick={()=>{setError('');setLoadAttempt(value=>value+1);}}>Retry loading profile</button>}
      {!['profile','business','reviews'].includes(active)&&message&&<p role="status" className={ui.message}>{message}</p>}
      {!data&&!error&&<p>Loading contractor profile…</p>}
      {data&&!data.saved&&data.hasRegistration&&active!=='summary'&&(
        <p className={ui.note}>Prefilled from the registration answers. Nothing is stored here until you save a section.</p>
      )}

      {data&&profile&&active==='profile'&&(
        <section className={ui.panel}>
          <header className={ui.panelHeader}>
            <div><h2>Profile information</h2><p>How the business is introduced at the top of its profile.</p></div>
          </header>
          <Carousel items={profile.coverMode==='photo'?covers.slice(0,1):covers} label="Profile cover"/>
          <MainProfileVideo key={contractorId} {...shared} onSelected={id=>set('mainVideoId',id)}/>
          <form onSubmit={event=>{event.preventDefault();saveProfile(true);}}>
            <fieldset className={ui.form} disabled={busy}>
              {text('businessName','Business / contractor name',{max:160,required:true})}
              <ServicePicker options={data.mainServices?.options??[]} value={profile.mainServiceIds}
                disabled={busy} onChange={ids=>set('mainServiceIds',ids)}/>
              <div className={ui.full}>
                <MediaField label="Business logo" hint="Required before the profile can be published." single removable={false}
                  items={logo} onChange={setLogo} disabled={busy} onError={setError}/>
              </div>
              <div className={ui.full}>
                <CoverSettings
                  mode={profile.coverMode}
                  onModeChange={value=>set('coverMode',value)}
                  items={covers}
                  onChange={setCovers}
                  disabled={busy}
                  onError={setError}
                />
              </div>
              <label className={ui.full}>About us / business description (optional)
                <textarea rows={6} maxLength={5000} value={profile.about??''} onChange={event=>set('about',event.target.value)}/>
                <small className={ui.hint}>{(profile.about??'').length} / 5000</small>
              </label>
            </fieldset>
            {error&&<p role="alert" className={ui.error}>{error}</p>}
            {message&&<p role="status" className={ui.message}>{message}</p>}
            <div className={ui.actions}>
              <button type="submit" className="button-primary" disabled={busy}>{busy?'Saving...':'Save profile information'}</button>
            </div>
          </form>
        </section>
      )}

      {data&&profile&&active==='business'&&(
        <section className={ui.panel}>
          <header className={ui.panelHeader}>
            <div><h2>Business details</h2><p>Contact details and social media links.</p></div>
          </header>
          <form onSubmit={event=>{event.preventDefault();saveProfile(false);}}>
            <fieldset className={ui.form} disabled={busy}>
              {text('businessName','Business name',{max:160,required:true})}
              {text('phone','Phone number',{max:35,type:'tel'})}
              {text('websiteUrl','Website URL',{type:'url'})}
              {text('businessAddress','Business address',{full:true})}
              {text('facebookUrl','Facebook URL',{type:'url'})}
              {text('instagramUrl','Instagram URL',{type:'url'})}
              {text('xUrl','X (Twitter) URL',{type:'url'})}
              <div className={ui.full}>
                <span className={ui.label}>Other social media links (optional)</span>
                {profile.otherSocialLinks.map((item,index)=>(
                  <div key={index} className={ui.linkRow}>
                    <input aria-label="Network name" placeholder="e.g. YouTube" maxLength={60} value={item.label}
                      onChange={event=>set('otherSocialLinks',profile.otherSocialLinks.map((value,i)=>i===index?{...value,label:event.target.value}:value))}/>
                    <input aria-label="Link" type="url" placeholder="https://" maxLength={500} value={item.url} required
                      onChange={event=>set('otherSocialLinks',profile.otherSocialLinks.map((value,i)=>i===index?{...value,url:event.target.value}:value))}/>
                    <button type="button" onClick={()=>set('otherSocialLinks',profile.otherSocialLinks.filter((_,i)=>i!==index))}>Remove</button>
                  </div>
                ))}
                {profile.otherSocialLinks.length<10&&(
                  <button type="button" className="button-secondary" onClick={()=>set('otherSocialLinks',[...profile.otherSocialLinks,{label:'',url:''}])}>+ Add link</button>
                )}
              </div>
            </fieldset>
            {error&&<p role="alert" className={ui.error}>{error}</p>}
            {message&&<p role="status" className={ui.message}>{message}</p>}
            <div className={ui.actions}>
              <button type="submit" className="button-primary" disabled={busy}>{busy?'Saving...':'Save business details'}</button>
            </div>
          </form>
        </section>
      )}

      {data&&active==='services'&&(
        <NamesSection key={'services-'+data.services.join('|')} title="Services provided" label="Service name"
          intro="The services this contractor offers." placeholder="e.g. Patio installation"
          initial={data.services} busy={busy} save={names=>saveNames('services',names)}/>
      )}
      {data&&active==='areas'&&(
        <NamesSection key={'areas-'+data.areas.join('|')} title="Areas served" label="Area / location name"
          intro="Cities, regions or neighbourhoods this contractor works in." placeholder="e.g. Toronto, ON"
          initial={data.areas} busy={busy} save={names=>saveNames('areas',names)}/>
      )}

      {data&&entityConfigs[active]&&(
        <EntitySection key={active} kind={active} title={showcaseSections.find(([key])=>key===active)[1]} {...shared}/>
      )}
      {data&&['projects','ideabooks'].includes(active)&&<ShowcaseImport key={'import-'+active} {...shared} refreshImportedMedia={refreshImportedMedia}/>}
      {data&&active==='messages'&&<EngagementSection key="messages" kind="messages" request={request}/>}
      {data&&active==='reviews'&&<>
        <EngagementSection key="review-submissions" kind="reviews" request={request} refresh={refresh}/>
        <ReviewsSection reviews={data.reviews??[]} error={error} message={message} {...shared}/>
      </>}
      {data&&active==='list-categories'&&(data.supportsListCategories
        ? <ListCategories {...shared}/>
        : <p>List categories require the latest backend update.</p>)}

      {data&&active==='summary'&&<>
        <section className={ui.panel}>
          <header className={ui.panelHeader}>
            <div><h2>Calculated information</h2><p>Updated automatically from the sections above.</p></div>
          </header>
          <dl className={ui.stats}>
            {[
              ['Total projects',data.stats.totalProjects],
              ['Total videos',data.stats.totalVideos],
              ['Total ideabooks',data.stats.totalIdeabooks],
              ['Total followers',data.stats.totalFollowers]
            ].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
          <small className={ui.hint}>Total videos includes videos added to projects.</small>
        </section>
        <Publication key={JSON.stringify(data.publicProfile)} contractorId={contractorId} publicSiteUrl={publicSiteUrl}
          identity={data.publicProfile} {...shared}/>
      </>}
    </div>
  );
}
