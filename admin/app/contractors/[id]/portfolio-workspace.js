'use client';

import {useEffect,useState} from 'react';
import {portfolioAction} from '../../portfolio-actions';
import ProfilePublication from './profile-publication';
import PortfolioCredentials from './portfolio-credentials';
import styles from './portfolio-editor.module.css';
import ui from './portfolio-workspace.module.css';

const galleryName='Category gallery';

function encode(file){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();

    reader.onload=()=>resolve(
      String(reader.result).split(',')[1]
    );

    reader.onerror=()=>reject(
      Error('Could not read photograph.')
    );

    reader.readAsDataURL(file);
  });
}

function PhotoCard({contractorId,item,busy,onRemove}){
  const [preview,setPreview]=useState('');
  const [error,setError]=useState('');

  useEffect(()=>{
    let active=true;

    portfolioAction(contractorId,'readMedia',item.id)
      .then(result=>{
        if(!active)return;

        if(!result.ok){
          setError(result.message);
          return;
        }

        setPreview(
          'data:'+result.data.mimeType+
          ';base64,'+result.data.image
        );
      })
      .catch(()=>{
        if(active)setError('Preview unavailable.');
      });

    return ()=>{active=false;};
  },[contractorId,item.id]);

  return (
    <article className={ui.photoCard}>
      <div className={ui.photo}>
        {preview?(
          <img src={preview}
            alt={item.caption||'Portfolio photograph'}
            loading="lazy"/>
        ):(
          <span>{error||'Loading photograph...'}</span>
        )}
      </div>

      <div className={ui.photoFooter}>
        <small>
          {(Number(item.sizeBytes)/1024).toFixed(0)} KB
        </small>

        <button
          type="button"
          disabled={busy}
          onClick={()=>onRemove(item)}>
          Remove
        </button>
      </div>
    </article>
  );
}

export default function PortfolioWorkspace({
  contractorId,
  section='all',
  onBusyChange
}){
  const [tab,setTab]=useState('projects');
  const active=section==='all'?tab:section;

  const [data,setData]=useState(null);
  const [media,setMedia]=useState([]);
  const [selected,setSelected]=useState('');
  const [categoryName,setCategoryName]=useState('');
  const [categoryMode,setCategoryMode]=useState(null);

  const [projectForm,setProjectForm]=useState(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [message,setMessage]=useState('');

  const categories=data?.categories??[];
  const projects=data?.projects??[];

  const current=categories.find(
    item=>item.id===selected
  )??categories[0];

  const currentProjects=projects.filter(
    item=>item.categoryId===current?.id
  );

  const categoryGallery=currentProjects.find(
    item=>item.name===galleryName
  );

  const namedProjects=currentProjects.filter(
    item=>item.id!==categoryGallery?.id
  );

  async function request(action,id=null,body={}){
    const result=await portfolioAction(
      contractorId,action,id,body
    );

    if(!result.ok)throw Error(result.message);

    return result.data;
  }

  async function refresh(){
    const [portfolio,images]=await Promise.all([
      request('list'),
      request('listMedia')
    ]);

    setData(portfolio);
    setMedia(images.media??[]);

    return portfolio;
  }

  useEffect(()=>{
    let active=true;

    Promise.all([
      portfolioAction(contractorId,'list'),
      portfolioAction(contractorId,'listMedia')
    ]).then(([portfolio,images])=>{
      if(!active)return;

      if(!portfolio.ok)throw Error(portfolio.message);
      if(!images.ok)throw Error(images.message);

      setData(portfolio.data);
      setMedia(images.data.media??[]);
    }).catch(error=>{
      if(active)setError(error.message);
    });

    return ()=>{active=false;};
  },[contractorId]);

  useEffect(()=>{
    if(active==='projects'){
      onBusyChange?.(busy);
    }

    return ()=>{
      if(active==='projects')onBusyChange?.(false);
    };
  },[busy,active,onBusyChange]);

  async function run(operation){
    if(busy)return;

    setBusy(true);
    setError('');
    setMessage('');

    try{
      await operation();
    }catch(error){
      setError(error.message||'Could not save changes.');
    }finally{
      setBusy(false);
    }
  }

  function chooseCategory(id){
    setSelected(id);
    setCategoryMode(null);
    setProjectForm(null);
    setError('');
    setMessage('');
  }

  async function saveCategory(event){
    event.preventDefault();

    const name=categoryName.trim();

    if(!name)return;

    await run(async()=>{
      const previous=categoryMode==='edit'?current:null;

      const result=await request(
        'saveCategory',
        previous?.id??null,
        {
          name,
          sortOrder:previous?.sortOrder??0
        }
      );

      const updated=await refresh();

      const saved=updated.categories.find(
        item=>item.id===(previous?.id??result?.id)
      )??updated.categories.find(
        item=>item.name===name
      );

      if(saved)setSelected(saved.id);

      setCategoryMode(null);
      setCategoryName('');
      setProjectForm(null);

      setMessage(
        previous
          ?'Category updated.'
          :'Category created. Add photographs below.'
      );
    });
  }

  async function removeCategory(){
    if(!current)return;

    if(!window.confirm(
      'Remove this empty category?'
    ))return;

    await run(async()=>{
      await request('deleteCategory',current.id);
      await refresh();

      setSelected('');
      setCategoryMode(null);
      setProjectForm(null);
      setMessage('Category removed.');
    });
  }

  // A category gallery uses the existing project table.
  // This avoids a new database migration.
  // Existing named projects are never overwritten.

  async function ensureCategoryGallery(category){
    const latest=await request('list');

    const existing=latest.projects.find(
      item=>item.categoryId===category.id&&
        item.name===galleryName
    );

    if(existing)return existing.id;

    const result=await request('saveProject',null,{
      name:galleryName,
      categoryId:category.id,
      description:'',
      published:false,
      sortOrder:0
    });

    const updated=await refresh();

    const saved=updated.projects.find(
      item=>item.id===result?.id
    )??updated.projects.find(
      item=>item.categoryId===category.id&&
        item.name===galleryName
    );

    if(!saved)throw Error(
      'Could not prepare the category gallery.'
    );

    return saved.id;
  }

  async function upload(event,projectId=null){
    const files=Array.from(event.target.files??[]);

    event.target.value='';

    if(!current||!files.length||busy)return;

    for(const file of files){
      if(
        !['image/jpeg','image/png','image/webp']
          .includes(file.type)||
        file.size===0||
        file.size>2097152
      ){
        setError(
          'Use JPEG, PNG or WebP photographs up to 2 MB each.'
        );
        return;
      }
    }

    const category=current;

    await run(async()=>{
      let count=0;

      try{
        const target=projectId??
          await ensureCategoryGallery(category);

        for(const file of files){
          setMessage(
            'Uploading photograph '+(count+1)+
            ' of '+files.length+'...'
          );

          await request('uploadImage',null,{
            projectId:target,
            image:await encode(file)
          });

          count++;
        }

        setMessage(count+' photographs uploaded.');

      }catch(error){
        setMessage(
          count+' photographs uploaded before stopping.'
        );

        throw error;
      }finally{
        await refresh();
      }
    });
  }

  async function removePhoto(item){
    if(!window.confirm('Remove this photograph?'))return;

    await run(async()=>{
      await request('deleteMedia',item.id);
      await refresh();
      setMessage('Photograph removed.');
    });
  }

  async function saveProject(event){
    event.preventDefault();

    if(!current||!projectForm)return;

    const form=projectForm;
    const name=form.name.trim();

    if(name.toLowerCase()===galleryName.toLowerCase()){
      setError('Choose another project name.');
      return;
    }

    await run(async()=>{
      await request(
        'saveProject',
        form.id??null,
        {
          name,
          categoryId:current.id,
          description:form.description??'',
          published:form.published===true,
          sortOrder:form.sortOrder??0
        }
      );

      setProjectForm(null);

      await refresh();
      setMessage('Project saved.');
    });
  }

  async function setProjectVisibility(project,published){
    if(!project)return;

    await run(async()=>{
      await request('saveProject',project.id,{
        name:project.name,
        categoryId:project.categoryId,
        description:project.description??'',
        sortOrder:project.sortOrder??0,
        published
      });

      await refresh();
      setMessage('Project visibility updated.');
    });
  }

  async function removeProject(project){
    if(!window.confirm('Remove this empty project?'))return;

    await run(async()=>{
      await request('deleteProject',project.id);
      await refresh();
      setProjectForm(null);
      setMessage('Project removed.');
    });
  }

  function gallery(project,label){
    const photos=project
      ?media.filter(item=>item.projectId===project.id)
      :[];

    return (
      <section className={ui.gallery}>
        <div className={ui.galleryHeader}>
          <div>
            <h3>{label}</h3>
            <small>
              {photos.length} photographs
            </small>
          </div>

          <label className={ui.uploadButton}>
            + Add photos
            <input
              type="file"
              multiple
              disabled={busy}
              accept="image/jpeg,image/png,image/webp"
              onChange={event=>upload(event,project?.id)}
            />
          </label>
        </div>

        {project?.description&&(
          <p>{project.description}</p>
        )}

        <div className={ui.photoGrid}>
          {photos.map(item=>(
            <PhotoCard
              key={item.id}
              contractorId={contractorId}
              item={item}
              busy={busy}
              onRemove={removePhoto}
            />
          ))}

          <label className={ui.uploadTile}>
            <strong>+</strong>
            <span>Upload photographs</span>
            <small>Select multiple images</small>

            <input
              type="file"
              multiple
              disabled={busy}
              accept="image/jpeg,image/png,image/webp"
              onChange={event=>upload(event,project?.id)}
            />
          </label>
        </div>

        {project&&(
          <label className={ui.checkbox}>
            <input
              type="checkbox"
              disabled={busy}
              checked={project.published===true}
              onChange={event=>setProjectVisibility(
                project,event.target.checked
              )}
            />
            Include in future public profile
          </label>
        )}
      </section>
    );
  }

  return (
    <section className={ui.workspace}>

      {section==='all'&&(
        <nav className={ui.tabs}>
          {[
            ['projects','Projects & portfolio'],
            ['appearance','Profile appearance'],
            ['credentials','Credentials & awards']
          ].map(([value,label])=>(
            <button
              key={value}
              type="button"
              disabled={busy}
              aria-pressed={active===value}
              onClick={()=>setTab(value)}>
              {label}
            </button>
          ))}
        </nav>
      )}

      {error&&(
        <p role="alert" className={ui.error}>{error}</p>
      )}

      {message&&(
        <p role="status" className={ui.message}>{message}</p>
      )}

      {!data&&!error&&<p>Loading portfolio...</p>}

      {!data&&error&&(
        <button
          type="button"
          onClick={()=>run(refresh)}>
          Retry
        </button>
      )}

      {data&&active==='projects'&&<>
        <header className={ui.header}>
          <div>
            <h2>Projects & portfolio</h2>
            <p>
              Organize photographs by category.
              Add named projects only when needed.
            </p>
          </div>

          <button
            type="button"
            className="button-primary"
            disabled={busy}
            onClick={()=>{
              setCategoryMode('new');
              setCategoryName('');
            }}>
            + New category
          </button>
        </header>

        <div className={ui.categoryTabs}>
          {categories.map(item=>(
            <button
              key={item.id}
              type="button"
              disabled={busy}
              aria-pressed={current?.id===item.id}
              onClick={()=>chooseCategory(item.id)}>
              {item.name}
            </button>
          ))}
        </div>

        {categoryMode&&(
          <form
            className={ui.categoryForm}
            onSubmit={saveCategory}>

            <label>
              {categoryMode==='edit'
                ?'Rename category'
                :'Category name'}

              <input
                autoFocus
                required
                maxLength={120}
                value={categoryName}
                onChange={event=>setCategoryName(
                  event.target.value
                )}
                placeholder="e.g. Patio, Landscape, Pool"
              />
            </label>

            <div className={ui.actions}>
              <button
                type="submit"
                className="button-primary"
                disabled={busy}>
                {categoryMode==='edit'
                  ?'Save changes'
                  :'Create category'}
              </button>

              <button
                type="button"
                className="button-secondary"
                disabled={busy}
                onClick={()=>setCategoryMode(null)}>
                Cancel
              </button>
            </div>
          </form>
        )}

        {!current&&!categoryMode&&(
          <div className={ui.empty}>
            <h3>Create your first category</h3>
            <p>
              Once created, upload photographs directly
              underneath the category.
            </p>
          </div>
        )}

        {current&&(
          <div className={ui.categoryPanel}>

            <div className={ui.header}>
              <div>
                <h2>{current.name}</h2>
                <p>
                  Manage this category and its photographs.
                </p>
              </div>

              <div className={ui.actions}>
                <button
                  type="button"
                  className="button-secondary"
                  disabled={busy}
                  onClick={()=>{
                    setCategoryName(current.name);
                    setCategoryMode('edit');
                  }}>
                  Edit category
                </button>

                <button
                  type="button"
                  className="button-secondary"
                  disabled={busy}
                  onClick={removeCategory}>
                  Remove category
                </button>
              </div>
            </div>

            {gallery(
              categoryGallery,
              current.name+' photographs'
            )}

            <div className={ui.optionalProjects}>
              <div className={ui.header}>
                <div>
                  <h3>Named projects</h3>
                  <p>
                    Optional: group photographs into
                    individual projects.
                  </p>
                </div>

                <button
                  type="button"
                  className="button-secondary"
                  disabled={busy}
                  onClick={()=>setProjectForm({
                    name:'',
                    description:'',
                    published:false,
                    sortOrder:0
                  })}>
                  + Add project
                </button>
              </div>

              {projectForm&&(
                <form
                  className={ui.projectForm}
                  onSubmit={saveProject}>

                  <label>
                    Project name

                    <input
                      required
                      maxLength={180}
                      value={projectForm.name}
                      onChange={event=>setProjectForm(
                        previous=>({
                          ...previous,
                          name:event.target.value
                        })
                      )}
                    />
                  </label>

                  <label>
                    Description

                    <textarea
                      rows={3}
                      maxLength={5000}
                      value={projectForm.description??''}
                      onChange={event=>setProjectForm(
                        previous=>({
                          ...previous,
                          description:event.target.value
                        })
                      )}
                    />
                  </label>

                  <div className={ui.actions}>
                    <button
                      type="submit"
                      className="button-primary"
                      disabled={busy}>
                      {projectForm.id
                        ?'Save project'
                        :'Create project'}
                    </button>

                    <button
                      type="button"
                      className="button-secondary"
                      disabled={busy}
                      onClick={()=>setProjectForm(null)}>
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {namedProjects.map(project=>(
                <div
                  key={project.id}
                  className={ui.projectPanel}>

                  <div className={ui.actions}>
                    <button
                      type="button"
                      className="button-secondary"
                      disabled={busy}
                      onClick={()=>setProjectForm({
                        ...project
                      })}>
                      Edit {project.name}
                    </button>

                    <button
                      type="button"
                      className="button-secondary"
                      disabled={busy}
                      onClick={()=>removeProject(project)}>
                      Remove project
                    </button>
                  </div>

                  {gallery(project,project.name)}
                </div>
              ))}
            </div>
          </div>
        )}
      </>}

      {data&&active==='appearance'&&<>
        {data.publicProfile&&(
          <div className={styles.url}>
            <strong>Business profile URL</strong>

            <code>
              {data.publicProfile.publicUrl||
                '/'+data.publicProfile.slug}
            </code>

            <small>
              {data.publicProfile.published
                ?'Published'
                :'Private — not published'}
            </small>

            {data.publicProfile.publicUrl&&
             data.publicProfile.published&&(
              <a
                href={data.publicProfile.publicUrl}
                target="_blank"
                rel="noopener noreferrer">
                Open public business profile
              </a>
            )}

            {!data.publicProfile.publicUrl&&(
              <small>
                Reserved for the future Quality Copilot website.
              </small>
            )}
          </div>
        )}

        <ProfilePublication
          contractorId={contractorId}
          projects={[]}
          identity={data.publicProfile}
          onChanged={refresh}
          onBusyChange={onBusyChange}
        />
      </>}

      {data&&active==='credentials'&&(
        <PortfolioCredentials
          contractorId={contractorId}
          onBusyChange={onBusyChange}
        />
      )}
    </section>
  );
}