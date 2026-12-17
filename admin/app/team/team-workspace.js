'use client';

import {useState} from 'react';
import {useRouter} from 'next/navigation';

import {saveTeamAction} from './actions';
import TeamBoard from './board';
import PermanentBoardSettings,{
  permanentBoardId
} from './permanent-board-settings';
import styles from './team.module.css';

export default function TeamWorkspace({data,leads}){
  const router=useRouter();

  const [tab,setTab]=useState('members');
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState(null);
  const [member,setMember]=useState(null);
  const [project,setProject]=useState(null);
  const [task,setTask]=useState(null);
  const [taskProject,setTaskProject]=useState(
    data.projects[0]?.id||''
  );
  const [shareLink,setShareLink]=useState('');

  const currentProject=data.projects.find(
    p=>p.id===taskProject
  );

  const assignableMembers=data.members.filter(
    m=>!m.blocked||m.id===task?.assigneeId
  );

  async function save(body,form){
    if(busy)return false;

    setBusy(true);
    setNotice(null);

    try{
      const result=await saveTeamAction(body);

      if(!result.ok){
        setNotice({
          error:true,
          text:result.message
        });

        return false;
      }

      if(body.action==='createShare'){
        setShareLink(
          window.location.origin+
          '/team-board/'+result.token
        );
      }

      setNotice({
        error:false,
        text:body.action==='remindTask'
          ?'Reminder queued for email delivery.'
          :'Changes saved successfully.'
      });

      form?.reset();

      router.refresh();

      return true;
    }catch{
      setNotice({
        error:true,
        text:'Request failed. Refresh before retrying.'
      });

      return false;
    }finally{
      setBusy(false);
    }
  }

  async function submitMember(event){
    event.preventDefault();

    const form=event.currentTarget;
    const fields=new FormData(form);

    const body={
      action:member?'updateMember':'createMember',
      ...(member?{id:member.id}:{
        email:fields.get('email'),
        password:fields.get('password')
      }),
      name:fields.get('name'),
      phone:fields.get('phone'),
      jobTitle:fields.get('jobTitle'),
      department:fields.get('department'),
      shareEmail:fields.has('shareEmail'),
      blocked:fields.has('blocked')
    };

    if(await save(body,form)){
      setMember(null);
    }
  }

  async function submitProject(event){
    event.preventDefault();

    const form=event.currentTarget;
    const fields=new FormData(form);

    if(await save({
      action:'saveProject',
      ...(project?{
        id:project.id,
        version:project.version
      }:{}),
      title:fields.get('title'),
      description:fields.get('description'),
      timeZone:fields.get('timeZone'),
      linkedBookingId:fields.get('linkedBookingId')||null,
      memberIds:fields.getAll('memberIds')
    },form)){
      setProject(null);
    }
  }

  async function submitTask(event){
    event.preventDefault();

    const form=event.currentTarget;
    const fields=new FormData(form);

    const assigneeId=fields.get('assigneeId')||null;

    if(!currentProject){
      setNotice({error:true,text:'Select a project.'});
      return;
    }

    if(String(fields.get('dueDate'))<String(fields.get('workDate'))){
      setNotice({
        error:true,
        text:'Due date cannot be before assigned date.'
      });
      return;
    }

    const addProjectMember=Boolean(
      assigneeId&&!currentProject.memberIds.includes(assigneeId)
    );

    if(addProjectMember){
      const person=assignableMembers.find(m=>m.id===assigneeId);

      if(!window.confirm(
        'Add '+person?.name+' to '+currentProject.title+
        ' and grant project access before assigning this task?'
      ))return;
    }

    if(await save({
      action:'saveTask',
      ...(task?{
        id:task.id,
        version:task.version
      }:{}),
      projectId:taskProject,
      assigneeId,
      addProjectMember,
      title:fields.get('title'),
      instructions:fields.get('instructions'),
      phase:fields.get('phase'),
      workDate:fields.get('workDate'),
      dueDate:fields.get('dueDate'),
      status:fields.get('status')
    },form)){
      setTask(null);
    }
  }

  async function submitShare(event){
    event.preventDefault();

    const form=event.currentTarget;
    const fields=new FormData(form);

    await save({
      action:'createShare',
      label:fields.get('label'),
      projectIds:fields.getAll('projectIds'),
      allowEmail:fields.has('allowEmail'),
      expiresInDays:Number(fields.get('expiresInDays'))
    },form);
  }

  function editTask(value){
    setTaskProject(value.projectId);
    setTask(value);
    setTab('tasks');

    window.scrollTo({
      top:0,
      behavior:'smooth'
    });
  }

  return (
    <main className={styles.shell}>
      <header className={styles.header}>
        <div>
          <span className={styles.eyebrow}>
            QUALITY COPILOT / OPERATIONS
          </span>

          <h1>Team workspace</h1>

          <p>
            Manage internal people, projects, assignments
            and daily work without creating customer bookings.
          </p>
        </div>

        <a className={styles.secondary} href="/">
          Back to admin
        </a>
      </header>

      <div className={styles.metrics}>
        {[
          ['Team members',data.members.length],
          ['Active members',data.members.filter(m=>!m.blocked).length],
          ['Projects',data.projects.length],
          ['Open tasks',data.tasks.filter(
            t=>['scheduled','in_progress'].includes(t.status)
          ).length],
          ['Completed',data.tasks.filter(
            t=>t.status==='completed'
          ).length]
        ].map(([label,count])=>(
          <div key={label} className={styles.metric}>
            <span>{label}</span>
            <strong>{count}</strong>
          </div>
        ))}
      </div>

      <nav className={styles.tabs} aria-label="Team management">
        {[
          ['members','Team Members'],
          ['projects','Internal Projects'],
          ['tasks','Task Management'],
          ['shares','Public Board Links']
        ].map(([id,label])=>(
          <button
            key={id}
            type="button"
            aria-pressed={tab===id}
            onClick={()=>setTab(id)}
          >
            {label}
          </button>
        ))}

        <a href="/team/time-clock">
          Team Time Clock
        </a>

        <a href="/operations?view=projects">
          Customer Projects
        </a>
      </nav>

      {notice&&(
        <div
          className={styles.notice}
          data-error={notice.error}
          role={notice.error?'alert':'status'}
        >
          {notice.text}
        </div>
      )}

      {tab==='members'&&(
        <div className={styles.split}>
          <section className={styles.panel}>
            <h2>{member?'Edit team member':'Add team member'}</h2>

            <p className={styles.muted}>
              Uses the existing application login.
              No subcontractor registration is required.
            </p>

            <form
              key={member?.id||'new-member'}
              className={styles.form}
              onSubmit={submitMember}
            >
              <label>
                Full name
                <input
                  name="name"
                  required
                  maxLength={100}
                  defaultValue={member?.name||''}
                />
              </label>

              <label>
                Work email
                <input
                  name="email"
                  type="email"
                  required
                  maxLength={254}
                  readOnly={!!member}
                  defaultValue={member?.email||''}
                />
              </label>

              {!member&&(
                <label>
                  Initial password
                  <input
                    name="password"
                    type="password"
                    minLength={8}
                    maxLength={256}
                    autoComplete="new-password"
                    required
                  />
                </label>
              )}

              <label>
                Job title
                <input
                  name="jobTitle"
                  required
                  maxLength={100}
                  placeholder="Software Developer"
                  defaultValue={member?.jobTitle||''}
                />
              </label>

              <label>
                Department
                <input
                  name="department"
                  maxLength={100}
                  placeholder="Development / QA / Office"
                  defaultValue={member?.department||''}
                />
              </label>

              <label>
                Phone (optional)
                <input
                  name="phone"
                  maxLength={35}
                  defaultValue={member?.phone||''}
                />
              </label>

              <label className={styles.checkbox}>
                <input
                  name="shareEmail"
                  type="checkbox"
                  defaultChecked={member?.shareEmail||false}
                />
                Permit this work email on shared boards
              </label>

              {member&&(
                <label className={styles.checkbox}>
                  <input
                    name="blocked"
                    type="checkbox"
                    defaultChecked={member.blocked}
                  />
                  Deactivate account
                </label>
              )}

              <button className={styles.primary} disabled={busy}>
                {busy?'Saving...':member?'Save changes':'Create team member'}
              </button>

              {member&&(
                <button
                  type="button"
                  className={styles.secondary}
                  onClick={()=>setMember(null)}
                >
                  Cancel editing
                </button>
              )}
            </form>
          </section>

          <section className={styles.panel}>
            <h2>Team directory</h2>

            <div className={styles.directory}>
              {data.members.map(person=>(
                <article key={person.id}>
                  <div className={styles.avatar}>
                    {person.name.slice(0,2).toUpperCase()}
                  </div>

                  <div className={styles.personInfo}>
                    <strong>{person.name}</strong>
                    <small>{person.jobTitle} · {person.department}</small>
                    <small>{person.email}</small>
                    <small>
                      {person.blocked?'Inactive':'Active'}
                      {' · '}
                      {data.tasks.filter(
                        t=>t.assigneeId===person.id
                      ).length} tasks
                    </small>
                  </div>

                  <button
                    className={styles.secondary}
                    type="button"
                    onClick={()=>setMember(person)}
                  >
                    Edit
                  </button>
                </article>
              ))}

              {!data.members.length&&(
                <div className={styles.empty}>
                  Add your first team member.
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {tab==='projects'&&(
        <div className={styles.split}>
          <section className={styles.panel}>
            <h2>{project?'Edit project':'Create project'}</h2>

            <form
              key={project?.id||'new-project'}
              className={styles.form}
              onSubmit={submitProject}
            >
              <label>
                Project name
                <input
                  name="title"
                  required
                  maxLength={200}
                  defaultValue={project?.title||''}
                />
              </label>

              <label>
                Description
                <textarea
                  name="description"
                  rows={5}
                  maxLength={10000}
                  defaultValue={project?.description||''}
                />
              </label>

              <label>
                Linked lead or customer project (optional)
                <select
                  name="linkedBookingId"
                  defaultValue={project?.linkedBookingId||''}
                >
                  <option value="">No linked lead</option>
                  {leads.map(lead=>(
                    <option key={lead.id} value={lead.id}>
                      #{lead.id} · {lead.title}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Project time zone
                <input
                  name="timeZone"
                  required
                  maxLength={100}
                  defaultValue={project?.timeZone||'UTC'}
                  placeholder="Asia/Karachi"
                />
              </label>

              <p className={styles.muted}>
                Reminder emails follow the selected time zone.
              </p>

              <fieldset>
                <legend>Assigned team members</legend>

                <div className={styles.choices}>
                  {data.members.map(person=>(
                    <label
                      key={person.id}
                      className={styles.checkbox}
                    >
                      <input
                        type="checkbox"
                        name="memberIds"
                        value={person.id}
                        defaultChecked={
                          project?.memberIds.includes(person.id)||false
                        }
                        disabled={
                          person.blocked&&
                          !project?.memberIds.includes(person.id)
                        }
                      />

                      {person.name} · {person.jobTitle}
                    </label>
                  ))}
                </div>
              </fieldset>

              <button className={styles.primary} disabled={busy}>
                {busy?'Saving...':project?'Save project':'Create project'}
              </button>

              {project&&(
                <button
                  className={styles.secondary}
                  type="button"
                  onClick={()=>setProject(null)}
                >
                  Cancel editing
                </button>
              )}
            </form>
          </section>

          <section className={styles.panel}>
            <h2>Internal projects</h2>

            <div className={styles.projectList}>
              {data.projects.map(item=>{
                const tasks=data.tasks.filter(
                  t=>t.projectId===item.id&&t.status!=='cancelled'
                );

                const complete=tasks.filter(
                  t=>t.status==='completed'
                ).length;

                const percent=tasks.length
                  ?Math.round(complete/tasks.length*100)
                  :0;

                return (
                  <article key={item.id}>
                    <small className={styles.eyebrow}>
                      INTERNAL PROJECT
                    </small>

                    <h3>{item.title}</h3>

                    <p className={styles.muted}>
                      {item.memberIds.length} members
                      {' · '}
                      {tasks.length} tasks
                    </p>

                    <progress max={100} value={percent}/>

                    <small>
                      {percent}% complete
                      {' · '}
                      {complete}/{tasks.length} tasks
                    </small>

                    <div className={styles.cardActions}>
                      <button
                        type="button"
                        onClick={()=>setProject(item)}
                      >
                        Edit project
                      </button>

                      <button
                        type="button"
                        onClick={()=>{
                          setTask(null);
                          setTaskProject(item.id);
                          setTab('tasks');
                        }}
                      >
                        Add task
                      </button>
                    </div>
                  </article>
                );
              })}

              {!data.projects.length&&(
                <div className={styles.empty}>
                  Create your first internal project.
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {tab==='tasks'&&(
        <>
          <section className={styles.panel}>
            <h2>{task?'Edit task':'Assign a task'}</h2>

            <form
              className={styles.taskForm}
              key={task?.id||'new-task'}
              onSubmit={submitTask}
            >
              <label>
                Project
                <select
                  required
                  disabled={!!task}
                  value={taskProject}
                  onChange={event=>setTaskProject(event.target.value)}
                >
                  <option value="">Select project</option>
                  {data.projects.map(project=>(
                    <option key={project.id} value={project.id}>
                      {project.title}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Assigned to
                <select
                  key={taskProject}
                  name="assigneeId"
                  defaultValue={task?.assigneeId||''}
                >
                  <option value="">Unassigned</option>
                  {assignableMembers.map(person=>(
                    <option
                      key={person.id}
                      value={person.id}
                      disabled={person.blocked}
                    >
                      {person.name} · {person.jobTitle}
                      {!currentProject?.memberIds.includes(person.id)
                        ?' · Add to project':''}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Task title
                <input
                  name="title"
                  required
                  maxLength={200}
                  defaultValue={task?.title||''}
                />
              </label>

              <label>
                Assigned date
                <input
                  name="workDate"
                  type="date"
                  required
                  defaultValue={task?.workDate||''}
                />
              </label>

              <label>
                Due date
                <input
                  name="dueDate"
                  type="date"
                  required
                  defaultValue={task?.dueDate||task?.workDate||''}
                />
              </label>

              <label>
                Phase (optional)
                <input
                  name="phase"
                  maxLength={100}
                  defaultValue={task?.phase||''}
                  placeholder="Development / Testing"
                />
              </label>

              <label>
                Status
                <select
                  name="status"
                  defaultValue={task?.status||'scheduled'}
                >
                  <option value="scheduled">Scheduled / Pending</option>
                  <option value="in_progress">In progress</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </label>

              <label className={styles.full}>
                Instructions
                <textarea
                  name="instructions"
                  maxLength={10000}
                  rows={4}
                  defaultValue={task?.instructions||''}
                />
              </label>

              <div className={styles.full}>
                <p className={styles.muted}>
                  New assignments and rescheduling automatically
                  queue an email to the responsible team member.
                </p>

                <div className={styles.cardActions}>
                  <button
                    className={styles.primary}
                    disabled={busy||!taskProject}
                  >
                    {busy?'Saving...':task?'Save task':'Create task'}
                  </button>

                  {task&&(
                    <button
                      className={styles.secondary}
                      type="button"
                      onClick={()=>setTask(null)}
                    >
                      Cancel editing
                    </button>
                  )}
                </div>
              </div>
            </form>
          </section>

          <TeamBoard
            data={data}
            busy={busy}
            onEdit={editTask}
            onReminder={item=>save({
              action:'remindTask',
              id:item.id,
              projectId:item.projectId
            })}
          />
        </>
      )}

      {tab==='shares'&&(
        <PermanentBoardSettings
          data={data}
          busy={busy}
          onSave={body=>save(body)}
        />
      )}

      {tab==='shares'&&(
        <div className={styles.split}>
          <section className={styles.panel}>
            <h2>Create shareable Kanban board</h2>

            <p className={styles.muted}>
              Anyone with the generated link can view the selected
              projects without signing in. No task changes are permitted.
            </p>

            <form
              className={styles.form}
              onSubmit={submitShare}
            >
              <label>
                Board name
                <input
                  name="label"
                  required
                  maxLength={150}
                  defaultValue="Team work overview"
                />
              </label>

              <fieldset>
                <legend>Projects to share</legend>

                <div className={styles.choices}>
                  {data.projects
                    .filter(p=>p.status==='active')
                    .map(project=>(
                      <label
                        key={project.id}
                        className={styles.checkbox}
                      >
                        <input
                          name="projectIds"
                          value={project.id}
                          type="checkbox"
                        />
                        {project.title}
                      </label>
                    ))}
                </div>
              </fieldset>

              <label>
                Link expiry
                <select name="expiresInDays" defaultValue="30">
                  <option value="7">7 days</option>
                  <option value="30">30 days</option>
                  <option value="90">90 days</option>
                  <option value="365">1 year</option>
                </select>
              </label>

              <label className={styles.checkbox}>
                <input type="checkbox" name="allowEmail"/>
                Include approved work email contact links
              </label>

              <button
                className={styles.primary}
                disabled={busy||!data.projects.length}
              >
                Generate public link
              </button>
            </form>

            {shareLink&&(
              <div className={styles.shareResult}>
                <strong>Your shareable board</strong>

                <input
                  value={shareLink}
                  readOnly
                  aria-label="Generated share link"
                  onFocus={event=>event.target.select()}
                />

                <div className={styles.cardActions}>
                  <button
                    type="button"
                    onClick={async()=>{
                      try{
                        await navigator.clipboard.writeText(shareLink);
                        setNotice({error:false,text:'Link copied.'});
                      }catch{
                        setNotice({
                          error:true,
                          text:'Select the link and copy it manually.'
                        });
                      }
                    }}
                  >
                    Copy link
                  </button>

                  <a
                    href={shareLink}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Open board
                  </a>
                </div>

                <small>
                  Copy this link now. Only its secure hash
                  is stored in the database.
                </small>
              </div>
            )}
          </section>

          <section className={styles.panel}>
            <h2>Sharing history</h2>

            <div className={styles.projectList}>
              {data.shares
                .filter(share=>share.id!==permanentBoardId)
                .map(share=>(
                <article key={share.id}>
                  <h3>{share.label}</h3>

                  <p>
                    {share.projectIds.length} shared projects
                  </p>

                  <p className={styles.muted}>
                    Expires {share.expiresAt?.slice(0,10)}
                  </p>

                  {share.revokedAt?(
                    <strong>Revoked</strong>
                  ):(
                    <button
                      className={styles.secondary}
                      type="button"
                      disabled={busy}
                      onClick={()=>save({
                        action:'revokeShare',
                        id:share.id
                      })}
                    >
                      Revoke access
                    </button>
                  )}
                </article>
              ))}
            </div>
          </section>
        </div>
      )}
    </main>
  );
}