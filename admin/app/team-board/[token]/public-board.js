'use client';

import {useEffect} from 'react';
import {useRouter} from 'next/navigation';
import TeamBoard from '../../team/board';
import styles from '../../team/team.module.css';

export default function PublicBoard({data}){
  const router=useRouter();

  useEffect(()=>{
    const timer=setInterval(()=>{
      if(document.visibilityState==='visible'){
        router.refresh();
      }
    },30000);

    const refresh=()=>{
      if(document.visibilityState==='visible'){
        router.refresh();
      }
    };

    document.addEventListener('visibilitychange',refresh);

    return ()=>{
      clearInterval(timer);
      document.removeEventListener('visibilitychange',refresh);
    };
  },[router]);

  return (
    <main className={styles.shell}>
      <header className={styles.publicHeader}>
        <div className={styles.brandMark}>Q</div>

        <div>
          <strong>QUALITY COPILOT</strong>
          <small>TEAM PRODUCTIVITY WORKSPACE</small>
        </div>

        <span className={styles.live}>
          <i/> Live board
        </span>
      </header>

      <section className={styles.hero}>
        <span className={styles.eyebrow}>
          TEAM PERFORMANCE
        </span>

        <h1>{data.label||'Team work overview'}</h1>

        <p>
          Projects, responsibilities and progress
          in one shared workspace.
        </p>

        <small>
          Read-only shared board · Refreshes every 30 seconds
        </small>
      </section>

      <TeamBoard
        data={data}
        publicView={true}
      />

      <footer className={styles.footer}>
        Quality Copilot · Shared team overview
      </footer>
    </main>
  );
}