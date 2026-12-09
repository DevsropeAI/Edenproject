import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {sessionCookie,validSession} from '../../../../admin-auth';
import {adminRequest} from '../../../admin-api';
import QuestionEditor from './question-editor';
export const dynamic='force-dynamic';
export default async function ServiceQuestions({params}){
  if(!validSession((await cookies()).get(sessionCookie)?.value))redirect('/login');
  const {id}=await params;
  if(!/^[A-Za-z0-9]{1,20}$/.test(id))return <main>Service unavailable.</main>;
  let data;
  try{data=await adminRequest('/services/'+id+'/questions');}
  catch{return <main><a href="/?section=Services">Back to services</a><p role="alert">Could not load questions. Check the backend and try again.</p></main>;}
  return <main className="question-manager"><a href="/?section=Services">← Back to services</a>
    <section className="records"><h1>{data.service.title}: booking questions</h1>
      <p>Customers answer one question per screen after choosing their service date and request type. Changes apply to new requests; existing answers stay unchanged.</p>
      <QuestionEditor id={id} initial={data}/>
    </section></main>;
}
