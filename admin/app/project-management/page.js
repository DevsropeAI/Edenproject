import {notFound} from 'next/navigation';

import {adminRequest} from '../admin-api';

import PublicBoard from '../team-board/[token]/public-board';
import {readBoardMember} from './team-session';

export const dynamic='force-dynamic';

export const metadata={
  title:'Project Management | Quality Copilot',
  description:'Quality Copilot team project management overview.',
  robots:{
    index:false,
    follow:false,
    nocache:true
  },
  referrer:'no-referrer'
};

export default async function ProjectManagementPage(){
  let data;

  try{
    // The administrator API credential stays on the Next.js server.
    // Only explicitly published and sanitized board data reaches
    // the browser. No visitor account or session is required.
    data=await adminRequest('/project-management');
  }catch{
    notFound();
  }

  const member=await readBoardMember(data);
  return <PublicBoard data={data} member={member} teamSignIn/>;
}
