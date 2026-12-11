import {cookies} from 'next/headers';
import {redirect,notFound} from 'next/navigation';
import {sessionCookie,validSession} from '../../../admin-auth';
import {adminRequest} from '../../admin-api';
import {publicSiteUrl} from '../../public-site';
import {Header,LoadError} from '../header';
import ProjectEditor from '../project-editor';
import ui from '../projects.module.css';

export const dynamic='force-dynamic';

export default async function EditProject({params}){
  if(!validSession((await cookies()).get(sessionCookie)?.value))redirect('/login');
  const {id}=await params;
  if(!/^[a-f0-9-]{36}$/.test(id))notFound();
  let data;
  let project;
  try{[data,project]=await Promise.all([adminRequest('/website-projects'),adminRequest('/website-projects/projects/'+id)]);}
  catch(error){
    if(/unavailable/i.test(error.message??''))notFound();
    return <LoadError error={error} retry={'/website-projects/'+id}/>;
  }
  return <main><section className={'records '+ui.page}>
    <Header current="projects"/>
    <ProjectEditor key={project.id} project={project} categories={data.categories} siteUrl={publicSiteUrl()}/>
  </section></main>;
}
