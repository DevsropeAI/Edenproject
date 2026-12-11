import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {sessionCookie,validSession} from '../../../admin-auth';
import {adminRequest} from '../../admin-api';
import {Header,LoadError} from '../header';
import ProjectEditor from '../project-editor';
import ui from '../projects.module.css';

export const dynamic='force-dynamic';

export default async function NewProject(){
  if(!validSession((await cookies()).get(sessionCookie)?.value))redirect('/login');
  let data;
  try{data=await adminRequest('/website-projects');}
  catch(error){return <LoadError error={error} retry="/website-projects/new"/>;}
  return <main><section className={'records '+ui.page}>
    <Header current="projects"/>
    <ProjectEditor project={null} categories={data.categories}/>
  </section></main>;
}
