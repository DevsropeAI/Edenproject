import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {sessionCookie,validSession} from '../../admin-auth';
import {adminRequest} from '../admin-api';
import AdminSidebar from '../admin-sidebar';
import {updateApplicationStatus} from './actions';
import styles from './applications.module.css';

export const dynamic='force-dynamic';

const statuses=['new','contacted','onboarded','closed'];

const label=value=>
  value.charAt(0).toUpperCase()+value.slice(1);

const date=value=>new Date(value).toLocaleString('en-CA',{
  dateStyle:'medium',
  timeStyle:'short'
});

export default async function ApplicationsPage({searchParams}){
  if(!validSession((await cookies()).get(sessionCookie)?.value)){
    redirect('/login');
  }

  const params=await searchParams;

  const search=typeof params?.search==='string'
    ?params.search:'';

  const status=statuses.includes(params?.status)
    ?params.status:'';

  let data;

  try{
    data=await adminRequest('/subcontractor-applications');
  }catch{
    return (
      <main className={styles.main}>
        <h1>Subcontractor Applications</h1>
        <p role="alert">
          Could not load applications. Verify the backend
          and reviewed migration are ready.
        </p>
        <a href="/subcontractor-applications">Retry</a>
        {' · '}
        <a href="/">Admin home</a>
      </main>
    );
  }

  const items=data.items||[];

  const filtered=items.filter(a=>
    (!status||a.status===status)&&
    [
      a.name,
      a.email,
      a.phone,
      (a.services||[]).map(s=>s.title).join(' ')
    ].join(' ').toLowerCase().includes(search.trim().toLowerCase())
  );

  return (
    <div className="shell">
      <AdminSidebar>
        <nav>
          <a href="/">Admin home</a>
          <a href="/?section=Contractors">Contractors</a>
          <a href="/contractors/new">Add Contractor</a>
        </nav>
      </AdminSidebar>

      <main className={styles.main}>
        <div className={styles.header}>
          <div>
            <p className={styles.eyebrow}>
              PROFESSIONAL NETWORK
            </p>

            <h1>Subcontractor Applications</h1>

            <p>
              Review new applicants, contact them and manually
              create approved contractor profiles.
            </p>
          </div>

          <a className={styles.primary} href="/contractors/new">
            Add Contractor
          </a>
        </div>

        <div className={styles.metrics}>
          {[
            ['Total',items.length],
            ...statuses.map(s=>[
              label(s),
              items.filter(a=>a.status===s).length
            ])
          ].map(([name,count])=>(
            <div key={name}>
              <span>{name}</span>
              <strong>{count}</strong>
            </div>
          ))}
        </div>

        <form className={styles.filters} method="GET">
          <label>
            Search applications
            <input
              name="search"
              placeholder="Name, email or service"
              defaultValue={search}
            />
          </label>

          <label>
            Status
            <select name="status" defaultValue={status}>
              <option value="">All statuses</option>

              {statuses.map(s=>(
                <option key={s} value={s}>
                  {label(s)}
                </option>
              ))}
            </select>
          </label>

          <button type="submit">Filter</button>

          <a href="/subcontractor-applications">
            Clear
          </a>
        </form>

        <div className={styles.cards}>
          {filtered.map(a=>(
            <article className={styles.card} key={a.id}>
              <div className={styles.cardHeader}>
                <div>
                  <h2>{a.name}</h2>
                  <p>Received {date(a.createdAt)}</p>
                </div>

                <span
                  className={styles.badge}
                  data-status={a.status}
                >
                  {label(a.status)}
                </span>
              </div>

              <div className={styles.contact}>
                <a href={'mailto:'+encodeURIComponent(a.email)}>
                  {a.email}
                </a>

                {a.phone?(
                  <a href={'tel:'+a.phone.replace(/[^+0-9]/g,'')}>
                    {a.phone}
                  </a>
                ):(
                  <span>Phone not provided</span>
                )}
              </div>

              <h3>Professional services</h3>

              <div className={styles.services}>
                {(a.services||[]).map(s=>(
                  <span key={s.id}>{s.title}</span>
                ))}
              </div>

              <form
                className={styles.statusForm}
                action={updateApplicationStatus}
              >
                <input type="hidden" name="id" value={a.id}/>

                <label>
                  Application status
                  <select name="status" defaultValue={a.status}>
                    {statuses.map(s=>(
                      <option key={s} value={s}>
                        {label(s)}
                      </option>
                    ))}
                  </select>
                </label>

                <button type="submit">Save status</button>

                <a href="/contractors/new">
                  Create profile manually
                </a>
              </form>
            </article>
          ))}

          {!filtered.length&&(
            <div className={styles.empty}>
              No matching applications.
            </div>
          )}
        </div>
      </main>
    </div>
  );
}