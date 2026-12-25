import {entities} from './contractor-showcase.mjs';

const fail=(status,message)=>{
  throw Object.assign(Error(message),{status});
};

// Admin-only routes under /api/admin/contractor-showcase/<contractorId>.
export async function contractorShowcaseRoute({showcase,engagement,path,method,read}){
  if(path==='/api/admin/contractor-showcase/inbox'){
    if(method!=='POST')fail(405,'Method not allowed.');
    if(!engagement)fail(503,'Profile engagement unavailable.');
    const body=await read();
    return engagement.adminInbox(body?.kind,body??{});
  }
  if(path==='/api/admin/contractor-showcase/inbox-counts'){
    if(method!=='GET')fail(405,'Method not allowed.');
    if(!engagement)fail(503,'Profile engagement unavailable.');
    return engagement.adminCounts();
  }
  const match=/^\/api\/admin\/contractor-showcase\/([a-f0-9]{64})(\/.*)?$/.exec(path);
  if(!match)fail(404,'Showcase endpoint unavailable.');

  const contractorId=match[1];
  const suffix=match[2]??'';

  if(suffix==='/messages'||suffix==='/review-submissions'){
    if(method!=='GET')fail(405,'Method not allowed.');
    if(!engagement)fail(503,'Profile engagement unavailable.');
    return suffix==='/messages'
      ?{messages:await engagement.messages(contractorId)}
      :{submissions:await engagement.reviews(contractorId)};
  }

  const messageRead=/^\/messages\/([a-f0-9-]{36})$/.exec(suffix);
  if(messageRead){
    if(method!=='POST')fail(405,'Method not allowed.');
    if(!engagement)fail(503,'Profile engagement unavailable.');
    return engagement.markRead(contractorId,messageRead[1]);
  }

  const reviewReply=/^\/review-replies\/([a-f0-9-]{36})$/.exec(suffix);
  if(reviewReply){
    if(method!=='POST')fail(405,'Method not allowed.');
    if(!engagement)fail(503,'Profile engagement unavailable.');
    return engagement.replyToReview(
      contractorId,reviewReply[1],await read()
    );
  }

  const reviewDecision=/^\/review-submissions\/([a-f0-9-]{36})$/.exec(suffix);
  if(reviewDecision){
    if(method!=='POST')fail(405,'Method not allowed.');
    if(!engagement)fail(503,'Profile engagement unavailable.');
    return engagement.moderateReview(contractorId,reviewDecision[1],(await read())?.status);
  }

  if(suffix===''){
    if(method!=='GET')fail(405,'Method not allowed.');
    return showcase.get(contractorId);
  }
  const section=/^\/sections\/(profile|business|projects|videos|credentials|awards|ideabooks|list-categories|services|areas|reviews|summary)$/.exec(suffix);
  if(section&&method==='GET')return showcase.get(contractorId,section[1]);
  if(method==='POST'){
    if(suffix==='/profile')return showcase.saveProfile(contractorId,await read());
    if(suffix==='/slug')return showcase.saveSlug(contractorId,await read());
    if(suffix==='/publication')return showcase.savePublication(contractorId,await read());
    if(suffix==='/services')return showcase.saveServices(contractorId,await read());
    if(suffix==='/areas')return showcase.saveAreas(contractorId,await read());
    if(suffix==='/reorder')return showcase.reorder(contractorId,await read());
    if(suffix==='/media')return showcase.uploadMedia(contractorId,await read());
    if(suffix==='/upload-part')return showcase.uploadPart(contractorId,await read());
    if(suffix==='/logo')return showcase.saveLogo(contractorId,await read());
  }
  if(suffix==='/logo'&&method==='GET')return showcase.readLogo(contractorId);
  const listCategory=/^\/list-categories(?:\/([a-f0-9-]{36}))?$/.exec(suffix);
  if(listCategory){
    if(method==='POST')return showcase.saveListCategory(contractorId,await read(),listCategory[1]??null);
    if(method==='DELETE'&&listCategory[1])return showcase.deleteListCategory(contractorId,listCategory[1]);
    fail(405,'Method not allowed.');
  }
  const review=/^\/reviews\/([a-f0-9-]{36})$/.exec(suffix);
  if(review){
    if(method==='POST'||method==='DELETE'){
      await engagement?.assertManualReview(contractorId,review[1]);
    }
    if(method==='POST')return showcase.saveReview(contractorId,review[1],await read());
    if(method==='DELETE')return showcase.deleteReview(contractorId,review[1]);
    fail(405,'Method not allowed.');
  }

  const media=/^\/media\/([a-f0-9-]{36})$/.exec(suffix);
  if(media){
    if(method==='GET')return showcase.readMedia(contractorId,media[1]);
    if(method==='DELETE')return showcase.deleteMedia(contractorId,media[1]);
    fail(405,'Method not allowed.');
  }

  const entity=/^\/([a-z]+)(?:\/([a-f0-9-]{36}))?$/.exec(suffix);
  if(entity&&Object.hasOwn(entities,entity[1])){
    const id=entity[2]??null;
    if(method==='POST')return showcase.saveEntity(contractorId,entity[1],await read(),id);
    if(method==='DELETE'&&id)return showcase.deleteEntity(contractorId,entity[1],id);
    fail(405,'Method not allowed.');
  }

  fail(404,'Showcase endpoint unavailable.');
}

// Upload bodies carry base64 media (videos up to 10 MB → ~13.4 MB encoded).
export const showcaseBodyLimit=(method,path)=>
  method==='POST'&&path.endsWith('/upload-part')?250_000:
    method==='POST'&&/\/(media|logo)$/.test(path)?14_500_000:200_000;
