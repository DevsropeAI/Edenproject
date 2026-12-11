import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {sessionCookie,validSession} from '../../../admin-auth';
import {adminRequest} from '../../admin-api';
import {Header,LoadError} from '../header';
import CategoryManager from '../category-manager';
import ui from '../projects.module.css';

export const dynamic='force-dynamic';

export default async function Categories(){
  if(!validSession((await cookies()).get(sessionCookie)?.value))redirect('/login');
  let data;
  try{data=await adminRequest('/website-projects');}
  catch(error){return <LoadError error={error} retry="/website-projects/categories"/>;}
  return <main><section className={'records '+ui.page}>
    <Header current="categories"/>
    <CategoryManager categories={data.categories} icons={data.icons}/>
  </section></main>;
}
