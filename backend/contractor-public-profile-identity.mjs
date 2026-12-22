import {
  contractorSlug,
  validContractorSlug
} from './contractor-public-slug.mjs';

export async function reserveContractorSlug(run,slug,contractorId){
  await run(`INSERT INTO contractor_profile_slugs (slug,contractor_id) VALUES (?,?)
    ON DUPLICATE KEY UPDATE slug=slug`,slug,contractorId);
  const [row]=await run('SELECT contractor_id FROM contractor_profile_slugs WHERE slug=? FOR UPDATE',slug);
  return row?.contractor_id===contractorId;
}

export async function ensureContractorPublicProfile(
  run, contractorId, businessName, slugHistoryEnabled=false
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
      if(slugHistoryEnabled&&!await reserveContractorSlug(run,slug,contractorId))continue;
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
