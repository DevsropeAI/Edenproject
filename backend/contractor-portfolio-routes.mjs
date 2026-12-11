const fail=(status,message)=>{
  throw Object.assign(Error(message),{status});
};

export async function contractorPortfolioRoute({
  portfolio,path,method,user,admin=false,read
}){
  if(!admin){
    fail(403,'Portfolio management is restricted to administrators.');
  }

  const match=/^\/api\/admin\/contractor-portfolio\/([a-f0-9]{64})(\/.*)?$/.exec(path);

  if(!match){
    fail(404,'Portfolio endpoint unavailable.');
  }

  const contractorId=match[1];
  const suffix=match[2]??'';

  if(suffix===''){
    if(method!=='GET')fail(405,'Method not allowed.');
    return portfolio.list(contractorId);
  }

  if(suffix==='/visibility'&&method==='POST'){
    return portfolio.saveVisibility(contractorId,await read());
  }

  const media=/^\/media(?:\/([a-f0-9-]{36}))?$/.exec(suffix);

  if(media){
    const id=media[1]??null;

    if(method==='GET'){
      return id
        ?portfolio.readMedia(contractorId,id)
        :portfolio.listMedia(contractorId);
    }

    if(method==='POST'&&!id){
      return portfolio.uploadImage(contractorId,await read());
    }

    if(method==='DELETE'&&id){
      return portfolio.deleteMedia(contractorId,id);
    }

    fail(405,'Method not allowed.');
  }

  const credential=/^\/credentials(?:\/([a-f0-9-]{36}))?$/.exec(suffix);

  if(credential){
    const id=credential[1]??null;

    if(method==='GET'&&!id){
      return portfolio.listCredentials(contractorId);
    }

    if(method==='POST'){
      return portfolio.saveCredential(
        contractorId,await read(),id
      );
    }

    if(method==='DELETE'&&id){
      return portfolio.deleteCredential(contractorId,id);
    }

    fail(405,'Method not allowed.');
  }

  const category=/^\/categories(?:\/([a-f0-9-]{36}))?$/.exec(suffix);

  if(category){
    const id=category[1]??null;

    if(method==='POST'){
      return portfolio.saveCategory(
        contractorId,await read(),id
      );
    }

    if(method==='DELETE'&&id){
      return portfolio.deleteCategory(contractorId,id);
    }

    fail(405,'Method not allowed.');
  }

  const project=/^\/projects(?:\/([a-f0-9-]{36}))?$/.exec(suffix);

  if(project){
    const id=project[1]??null;

    if(method==='POST'){
      return portfolio.saveProject(
        contractorId,await read(),id
      );
    }

    if(method==='DELETE'&&id){
      return portfolio.deleteProject(contractorId,id);
    }

    fail(405,'Method not allowed.');
  }

  fail(404,'Portfolio endpoint unavailable.');
}