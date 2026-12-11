import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {sessionCookie,validSession} from '../../admin-auth';
import {adminRequest} from '../admin-api';
import {publicSiteUrl} from '../public-site';
import ProjectList from './project-list';
import ui from './projects.module.css';
import {Header,LoadError} from './header';

export const dynamic='force-dynamic';

export default async function WebsiteProjects(){
  if(!validSession((await cookies()).get(sessionCookie)?.value))redirect('/login');
  let data;
  try{data=await adminRequest('/website-projects');}
  catch(error){return <LoadError error={error} retry="/website-projects"/>;}
  return <main><section className={'records '+ui.page}>
    <Header current="projects"><a className={ui.primary} href="/website-projects/new">+ Add project</a></Header>
    <ProjectList projects={data.projects} categories={data.categories} siteUrl={publicSiteUrl()}/>
  </section></main>;
}
