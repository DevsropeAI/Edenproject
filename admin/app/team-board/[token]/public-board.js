'use client';

import {useEffect, useRef, useState} from 'react';
import {useRouter} from 'next/navigation';
import {completeBoardTask, signInToBoard, signOutOfBoard} from '../../project-management/actions';
import styles from './public-board.module.css';

const statuses = [
  {id: 'in_progress', label: 'In progress'},
  {id: 'scheduled', label: 'Pending'},
  {id: 'completed', label: 'Done'},
];
const dateFormat = new Intl.DateTimeFormat('en', {dateStyle: 'medium', timeZone: 'UTC'});
const timestampFormat = new Intl.DateTimeFormat('en', {dateStyle: 'medium', timeZone: 'Asia/Karachi'});

function dateLabel(value, format = dateFormat) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : format.format(date);
}

export default function PublicBoard({data, member = null, teamSignIn = false}) {
  const router = useRouter();
  const running = useRef(false);
  const [showSignIn, setShowSignIn] = useState(false);
  const [busy, setBusy] = useState('');
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    const refresh = () => {
      if (!running.current && document.visibilityState === 'visible') router.refresh();
    };
    const timer = setInterval(refresh, 30000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [router]);

  async function run(id, action, message) {
    if (running.current) return;
    running.current = true;
    setFeedback(null);
    setBusy(id);
    try {
      const result = await action();
      if (result?.ok === false) {
        setFeedback({id, error: true, message: result.message});
        return;
      }
      if (id === 'sign-in') setShowSignIn(false);
      if (message) setFeedback({message});
      router.refresh();
    } catch {
      setFeedback({id, error: true, message: 'The request could not be completed. Try again.'});
    } finally {
      running.current = false;
      setBusy('');
    }
  }

  const projects = new Map(data.projects.map(project => [project.id, project.title]));
  const assignees = new Map(data.members.map(person => [person.id, person.name]));
  const myTasks = new Map(member?.tasks.map(task => [task.id, task]) ?? []);
  const groups = statuses.map(status => ({
    ...status,
    tasks: data.tasks.filter(task => task.status === status.id),
  })).filter(group => group.tasks.length);

  return <main className={styles.page}>
    <div className={styles.board}>
      <header className={styles.heading}>
        <h1>{data.label || 'Project Management'}</h1>
        {teamSignIn && (member
          ? <div className={styles.account}><span>{member.name}</span>
            <button type="button" disabled={Boolean(busy)} onClick={() => run('sign-out', signOutOfBoard)}>Sign out</button></div>
          : <button type="button" aria-expanded={showSignIn} aria-controls="team-board-sign-in"
            onClick={() => setShowSignIn(value => !value)} disabled={Boolean(busy)}>Team sign in</button>)}
      </header>
      {teamSignIn && !member && showSignIn && <form id="team-board-sign-in" className={styles.signIn} onSubmit={event => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        void run('sign-in', () => signInToBoard(form));
      }}>
        <label>Team email<input type="email" name="email" required autoComplete="username" maxLength={254}/></label>
        <label>Password<input type="password" name="password" required autoComplete="current-password" maxLength={256}/></label>
        <button className={styles.primary} type="submit" disabled={Boolean(busy)}>{busy === 'sign-in' ? 'Signing in…' : 'Sign in'}</button>
        {feedback?.id === 'sign-in' && <p className={styles.error} role="alert">{feedback.message}</p>}
      </form>}
      {feedback && !feedback.id && <p className={styles.feedback} role="status">{feedback.message}</p>}
      {feedback?.id === 'sign-out' && <p className={styles.error} role="alert">{feedback.message}</p>}
      {groups.length ? <div className={styles.list}>
        <div className={styles.columnLabels} aria-hidden="true"><span>Task</span><span>Assignee</span><span>Status</span></div>
        {groups.map(group => <details key={group.id} className={styles.group} open>
          <summary className={styles.groupHeading}>
            <span className={styles.chevron} aria-hidden="true">›</span>
            <span className={styles.badge} data-status={group.id}>{group.label}</span>
            <span className={styles.count}>{group.tasks.length}</span>
          </summary>
          {group.tasks.map(task => {
            const assignee = assignees.get(task.assigneeId) || 'Unassigned';
            const ownTask = task.assigneeId === member?.id ? myTasks.get(task.id) : null;
            return <details className={styles.task} key={task.id}>
              <summary className={styles.row}>
                <span className={styles.name}><span className={styles.chevron} aria-hidden="true">›</span>{task.title}</span>
                <span className={styles.assignee}>{assignee}</span>
                <span className={styles.badge} data-status={group.id}>{group.label}</span>
              </summary>
              <div className={styles.details}>
                <dl>
                  <div><dt>Project</dt><dd>{projects.get(task.projectId) || '—'}</dd></div>
                  <div><dt>Assigned date</dt><dd>{dateLabel(task.workDate)}</dd></div>
                  <div><dt>Due date</dt><dd>{dateLabel(task.dueDate)}{task.overdueDays > 0 && <small className={styles.overdue}>Overdue</small>}</dd></div>
                  <div><dt>Created</dt><dd>{dateLabel(task.createdAt, timestampFormat)}</dd></div>
                  {task.completedAt && <div><dt>Completed</dt><dd>{dateLabel(task.completedAt, timestampFormat)}</dd></div>}
                </dl>
                {ownTask?.instructions && <p className={styles.instructions}>{ownTask.instructions}</p>}
                {ownTask && group.id !== 'completed' && <button type="button" className={styles.primary} disabled={Boolean(busy)}
                  onClick={() => run(task.id, () => completeBoardTask(task.id), 'Task marked as done.')}>
                  {busy === task.id ? 'Completing…' : 'Mark complete'}
                </button>}
                {feedback?.id === task.id && <p className={styles.error} role="alert">{feedback.message}</p>}
              </div>
            </details>;
          })}
        </details>)}
      </div> : <p className={styles.empty}>No shared tasks yet.</p>}
    </div>
  </main>;
}
