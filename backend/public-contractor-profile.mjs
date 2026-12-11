import {validContractorSlug} from './contractor-public-slug.mjs';
import {readPortfolioImage} from './contractor-profile-media.mjs';

const fail=(status,message)=>{
  throw Object.assign(Error(message),{status});
};

function safeLink(value){
  if(typeof value!=='string'||!value)return '';

  try{
    const url=new URL(value);

    return ['http:','https:'].includes(url.protocol)&&
      !url.username&&!url.password
      ?url.href:'';
  }catch{
    return '';
  }
}

export function publicBusinessFields(row){
  const profile=typeof row.details==='string'
    ?JSON.parse(row.details)
    :row.details??{};

  return {
    businessName:profile.businessName??'',
    professionalCategory:profile.professionalCategory??'',
    about:profile.businessDescription??'',
    website:safeLink(profile.website),
    phone:row.show_phone?row.phone:'',
    address:row.show_address?profile.address??'':'',
    socialLinks:[
      ['Facebook',profile.facebook],
      ['Instagram',profile.instagram],
      ['LinkedIn',profile.linkedin],
      ['Website',profile.otherSocial]
    ].map(([label,value])=>({
      label,url:safeLink(value)
    })).filter(item=>item.url),
    areas:(Array.isArray(profile.areas)?profile.areas:[])
      .map(area=>({
        city:area.city??'',
        state:area.state??'',
        country:area.country??''
      }))
  };
}

export function createPublicContractors({
  run,first,enabled
}){
  async function profile(slug){
    if(!enabled)fail(404,'Profile unavailable.');

    if(!validContractorSlug(slug)){
      fail(404,'Profile unavailable.');
    }

    const row=await first(
      `SELECT p.contractor_id,p.slug,p.show_phone,
       p.show_address,u.phone,u.service,c.details
       FROM contractor_public_profiles p
       JOIN users u ON u.id=p.contractor_id
       JOIN contractor_profiles c ON c.user_id=u.id
       WHERE p.slug=? AND p.published=1
       AND u.contractor=1 AND u.blocked=0`,
      slug
    );

    if(!row)fail(404,'Profile unavailable.');

    const id=row.contractor_id;

    const logo=await first(
      `SELECT data FROM account_images
       WHERE user_id=? AND kind='profile'`,
      id
    );

    const services=await run(
      `SELECT DISTINCT s.title
       FROM services s
       WHERE s.active=1 AND (
         s.title=? OR EXISTS (
           SELECT 1 FROM contractor_services c
           WHERE c.user_id=? AND c.service_id=s.id
         )
       )
       ORDER BY s.title`,
      row.service,id
    );

    const subservices=await run(
      `SELECT s.name
       FROM contractor_subservice_selections c
       JOIN contractor_subservices s ON s.id=c.subservice_id
       JOIN services p ON p.id=s.service_id
       WHERE c.user_id=? AND s.active=1 AND p.active=1
       ORDER BY s.name`,
      id
    );

    const projects=await run(
      `SELECT p.id,p.name,p.description,
         p.category_id AS categoryId,c.name AS category
       FROM contractor_projects p
       JOIN contractor_portfolio_categories c
         ON c.id=p.category_id
         AND c.contractor_id=p.contractor_id
       WHERE p.contractor_id=? AND p.published=1
       ORDER BY p.sort_order,p.created_at DESC,p.id`,
      id
    );

    const media=await run(
      `SELECT m.id,m.project_id AS projectId,m.purpose
       FROM contractor_portfolio_media m
       LEFT JOIN contractor_projects p
         ON p.id=m.project_id
         AND p.contractor_id=m.contractor_id
       WHERE m.contractor_id=? AND m.media_type='image'
       AND (
         (m.purpose='cover' AND m.project_id IS NULL)
         OR (m.purpose='project' AND p.published=1)
       )
       ORDER BY m.sort_order,m.created_at,m.id`,
      id
    );

    const credentials=await run(
      `SELECT kind,title,issuer,description,
       DATE_FORMAT(issued_date,'%Y-%m-%d') AS issuedDate,
       public_link AS publicLink
       FROM contractor_credentials
       WHERE contractor_id=?
       ORDER BY sort_order,created_at,id`,
      id
    );

    const ratings=await first(
      `SELECT COUNT(*) AS total,
       AVG(CAST(JSON_UNQUOTE(
         JSON_EXTRACT(details,'$.rating')
       ) AS UNSIGNED)) AS average
       FROM bookings
       WHERE contractor_id=? AND status='completed'
       AND JSON_TYPE(JSON_EXTRACT(details,'$.rating'))='INTEGER'
       AND CAST(JSON_UNQUOTE(
         JSON_EXTRACT(details,'$.rating')
       ) AS UNSIGNED) BETWEEN 1 AND 5`,
      id
    );

    return {
      slug,
      ...publicBusinessFields(row),
      logo:logo?.data??null,
      services:services.map(item=>item.title),
      subservices:subservices.map(item=>item.name),
      coverImages:media.filter(item=>item.purpose==='cover')
        .map(item=>item.id),
      projects:projects.map(project=>({
        ...project,
        images:media.filter(item=>
          item.purpose==='project'&&item.projectId===project.id
        ).map(item=>item.id)
      })),
      credentials:credentials.map(item=>({
        ...item,publicLink:safeLink(item.publicLink)
      })),
      reviewCount:Number(ratings?.total??0),
      averageRating:Number(ratings?.average??0)
    };
  }

  async function media(slug,id){
    if(!enabled||!validContractorSlug(slug)){
      fail(404,'Image unavailable.');
    }

    const row=await first(
      `SELECT m.storage_key,m.mime_type,m.size_bytes,m.media_type
       FROM contractor_portfolio_media m
       JOIN contractor_public_profiles p
         ON p.contractor_id=m.contractor_id
       JOIN users u ON u.id=p.contractor_id
       JOIN contractor_profiles c ON c.user_id=u.id
       LEFT JOIN contractor_projects j
         ON j.id=m.project_id
         AND j.contractor_id=m.contractor_id
       WHERE p.slug=? AND m.id=? AND p.published=1
       AND u.contractor=1 AND u.blocked=0
       AND m.media_type='image'
       AND (
         (m.purpose='cover' AND m.project_id IS NULL)
         OR (m.purpose='project' AND j.published=1)
       )`,
      slug,id
    );

    return readPortfolioImage(row);
  }

  return {profile,media};
}