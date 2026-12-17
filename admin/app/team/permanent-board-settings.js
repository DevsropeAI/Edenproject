'use client';

import {useState} from 'react';

import styles from './team.module.css';

export const permanentBoardId=
  '00000000-0000-4000-8000-000000000015';

export default function PermanentBoardSettings({
  data,
  busy,
  onSave
}){
  const settings=data.shares.find(
    share=>share.id===permanentBoardId
  );

  const published=!!settings&&!settings.revokedAt;

  const [allProjects,setAllProjects]=useState(
    settings?.projectIds.includes('*')??true
  );

  async function submit(event){
    event.preventDefault();

    const fields=new FormData(event.currentTarget);

    await onSave({
      action:'configurePermanentBoard',
      enabled:true,
      label:fields.get('label'),
      allProjects,
      projectIds:fields.getAll('projectIds'),
      allowEmail:fields.has('allowEmail'),
      confirmPublic:fields.has('confirmPublic')
    });
  }

  return (
    <section className={styles.panel}>
      <div className={styles.header}>
        <div>
          <span className={styles.eyebrow}>
            PERMANENT PUBLIC WEBSITE
          </span>

          <h2>Project management board</h2>

          <p>
            A fixed website address for viewing team tasks
            without signing in.
          </p>
        </div>

        <strong
          style={{
            color:published?'#16834b':'#a66b08',
            whiteSpace:'nowrap'
          }}
        >
          {published?'Published':'Not published'}
        </strong>
      </div>

      <div className={styles.shareResult}>
        <strong>Website address</strong>

        <code style={{overflowWrap:'anywhere'}}>
          https://admin.qualitycopilot.ca/project-management
        </code>

        {published&&(
          <div className={styles.cardActions}>
            <a
              href="/project-management"
              target="_blank"
              rel="noopener noreferrer"
            >
              Open live board
            </a>

            <button
              type="button"
              onClick={async()=>{
                try{
                  await navigator.clipboard.writeText(
                    window.location.origin+'/project-management'
                  );
                }catch{
                  window.prompt(
                    'Copy project management website:',
                    window.location.origin+'/project-management'
                  );
                }
              }}
            >
              Copy website link
            </button>
          </div>
        )}
      </div>

      <form
        className={styles.form}
        onSubmit={submit}
      >
        <label>
          Website heading

          <input
            name="label"
            required
            maxLength={150}
            defaultValue={
              settings?.label||'Project Management'
            }
          />
        </label>

        <label className={styles.checkbox}>
          <input
            type="checkbox"
            checked={allProjects}
            onChange={event=>
              setAllProjects(event.target.checked)
            }
          />

          Include all current and future internal projects
        </label>

        {!allProjects&&(
          <fieldset>
            <legend>Choose projects to publish</legend>

            <div className={styles.choices}>
              {data.projects
                .filter(project=>project.status==='active')
                .map(project=>(
                  <label
                    key={project.id}
                    className={styles.checkbox}
                  >
                    <input
                      name="projectIds"
                      type="checkbox"
                      value={project.id}
                      defaultChecked={
                        settings?.projectIds.includes(project.id)
                        ||false
                      }
                    />

                    {project.title}
                  </label>
                ))}
            </div>
          </fieldset>
        )}

        <label className={styles.checkbox}>
          <input
            name="allowEmail"
            type="checkbox"
            defaultChecked={settings?.allowEmail||false}
          />

          Show email shortcuts for approved work email addresses
        </label>

        <p className={styles.muted}>
          The website displays published project names,
          task titles, assigned employees, dates and progress.
          Private instructions, customer details and payment
          records are excluded.
        </p>

        <label className={styles.checkbox}>
          <input
            name="confirmPublic"
            type="checkbox"
            required
          />

          I understand that anyone visiting this address can
          view the published information without logging in.
        </label>

        <div className={styles.cardActions}>
          <button
            className={styles.primary}
            disabled={busy}
          >
            {published
              ?'Update published board'
              :'Publish website'}
          </button>

          {published&&(
            <button
              type="button"
              className={styles.secondary}
              disabled={busy}
              onClick={()=>onSave({
                action:'configurePermanentBoard',
                enabled:false
              })}
            >
              Unpublish website
            </button>
          )}
        </div>
      </form>
    </section>
  );
}