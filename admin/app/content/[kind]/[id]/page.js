import {cookies} from 'next/headers';
import {redirect,notFound} from 'next/navigation';
import {sessionCookie,validSession} from '../../../../admin-auth';
import {adminRequest} from '../../../admin-api';
import ContentEditor from '../../content-editor';
import ProjectFeedEditor from '../../project-feed-editor';
export const dynamic='force-dynamic';
export default async function EditContent({params}){
  if(!validSession((await cookies()).get(sessionCookie)?.value))redirect('/login');
  const {kind,id}=await params;if(!['ideas','blogs'].includes(kind)||id!=='new'&&!/^\d+$/.test(id))notFound();
  let initial={kind:kind==='ideas'?'idea':'blog',title:'',caption:'',coverUrl:'',media:[],body:[],active:false,sortOrder:0};
  try{if(id!=='new')initial=await adminRequest('/home-content/'+id);}
  catch(error){return <main><a href={'/content/'+kind}>← Back</a><p role="alert">{error.message}</p></main>;}
  if(initial.kind!==(kind==='ideas'?'idea':'blog'))notFound();
  return <main className="content-manager"><a href={'/content/'+kind}>← Back to {kind==='ideas'?'project posts':'blogs'}</a><section className="records"><h1>{id==='new'?'Create':'Edit'} {kind==='ideas'?'project posts':'blog'}</h1>{kind==='ideas'?<ProjectFeedEditor initial={initial}/>:<ContentEditor initial={initial}/>}</section></main>;
}
