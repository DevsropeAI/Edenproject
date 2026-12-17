import {notFound} from 'next/navigation';
import {adminRequest} from '../../admin-api';
import PublicBoard from './public-board';

export const dynamic='force-dynamic';

export const metadata={
  title:'Team Work Overview | Quality Copilot',
  robots:{
    index:false,
    follow:false,
    nocache:true
  },
  referrer:'no-referrer'
};

export default async function PublicBoardPage({params}){
  const {token}=await params;

  if(!/^[a-f0-9]{64}$/.test(token)){
    notFound();
  }

  let data;

  try{
    // The backend admin credential stays on the server.
    // The backend validates the sharing token and returns
    // only the approved public projection.
    data=await adminRequest('/team-board/'+token);
  }catch{
    notFound();
  }

  return <PublicBoard data={data}/>;
}