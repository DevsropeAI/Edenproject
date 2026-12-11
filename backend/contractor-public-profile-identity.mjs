import {
  contractorSlug,
  validContractorSlug
} from './contractor-public-slug.mjs';

export async function ensureContractorPublicProfile(
  run, contractorId, businessName
){
  if(typeof contractorId!=='string'||
     !/^[a-f0-9]{64}$/.test(contractorId)){
    throw Error('Invalid contractor identity.');
  }

  const existing=await run(
    'SELECT slug FROM contractor_public_profiles WHERE contractor_id=?',
    contractorId
  );

  if(existing.length){
    return existing[0].slug;
  }

  for(let attempt=1;attempt<=1000;attempt++){
    const slug=contractorSlug(businessName,attempt);

    if(!validContractorSlug(slug)){
      throw Error('Invalid generated contractor slug.');
    }

    try{
      await run(
        'INSERT INTO contractor_public_profiles (contractor_id,slug,published) VALUES (?,?,FALSE)',
        contractorId,slug
      );

      return slug;
    }catch(error){
      if(error.code!=='ER_DUP_ENTRY')throw error;

      const owned=await run(
        'SELECT slug FROM contractor_public_profiles WHERE contractor_id=?',
        contractorId
      );

      if(owned.length)return owned[0].slug;
    }
  }

  throw Object.assign(
    Error('Could not allocate a unique business profile URL.'),
    {status:409}
  );
}