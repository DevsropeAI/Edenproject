import {cookies} from 'next/headers';
import {redirect,notFound} from 'next/navigation';
import {sessionCookie,validSession} from '../../../admin-auth';
import {adminRequest} from '../../admin-api';
export const dynamic='force-dynamic';
const thumbnail=item=>item.kind==='idea'?(item.media?.[0]?.source==='contractor-project'
  ?`/contractors/${item.media[0].contractorId}/media?id=${item.media[0].id}&preview=1`
  :(item.media.find(photo=>photo.url)?.url??'')):item.coverUrl;
export default async function ContentList({params}){
  if(!validSession((await cookies()).get(sessionCookie)?.value))redirect('/login');
  const {kind}=await params;if(!['ideas','blogs'].includes(kind))notFound();
  let items;
  try{items=(await adminRequest('/home-content')).filter(row=>row.kind===(kind==='ideas'?'idea':'blog'));}
  catch(error){return <main><a href="/">← Admin dashboard</a><p role="alert">{error.message||'Could not load content.'}</p><a href={'/content/'+kind}>Retry</a></main>;}
  return <main className="content-manager"><a href="/">← Admin dashboard</a><section className="records">
    <div className="content-list-heading"><div><h1>{kind==='ideas'?'Home project posts':'Home blogs'}</h1><p>Select subcontractor projects and the photos customers see in their home feed.</p></div><a className="content-primary" href={'/content/'+kind+'/new'}>{kind==='ideas'?'Select projects':'Write blog'}</a></div>
    <nav className="content-tabs"><a href="/content/ideas">Photo posts</a><a href="/content/blogs">Blogs</a></nav>
    {!items.length&&<p>No posts yet. Create your first one above.</p>}
    <div className="content-list">{items.map(item=><article key={item.id}>
      {thumbnail(item)?<img alt="" src={thumbnail(item).replace('/api/service-images/','/service-images/')}/>:<div className="content-photo-placeholder">{item.kind==='idea'?'Photo collection':'Article'}</div>}
      <div><h2>{item.title}</h2><p>{item.caption}</p><small>{item.active?'Published':'Draft'} · Display order {item.sortOrder}{item.kind==='idea'?' · '+item.media.length+' photos':''}</small></div>
      <a className="content-secondary" href={'/content/'+kind+'/'+item.id}>Edit {item.kind==='idea'?'post':'blog'}</a>
    </article>)}</div>
  </section></main>;
}
