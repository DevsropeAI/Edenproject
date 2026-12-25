const fs=require('fs');
const assert=require('assert');
const staged=new Map();

const read=p=>fs.readFileSync(p,'utf8').replace(/\r\n/g,'\n');

function replace(s,a,b){
  assert(s.includes(a),'Missing anchor: '+a);
  return s.replace(a,b);
}

// Register reviewed migration.

const migrationPath='backend/migrations/startup.mjs';
let migration=read(migrationPath);

assert(!migration.includes('contractor-review-interactions.mjs'));

migration=replace(
  migration,
  "import {runContractorAwardsMigration,version as contractorAwardsVersion} from './contractor-awards.mjs';",
  `import {runContractorAwardsMigration,version as contractorAwardsVersion} from './contractor-awards.mjs';
import {runContractorReviewInteractionsMigration,version as contractorReviewInteractionsVersion} from './contractor-review-interactions.mjs';`
);

migration=replace(
  migration,
  '  {version:contractorAwardsVersion,run:runContractorAwardsMigration},',
  `  {version:contractorAwardsVersion,run:runContractorAwardsMigration},
  {version:contractorReviewInteractionsVersion,run:runContractorReviewInteractionsMigration},`
);

staged.set(migrationPath,migration);

// Use existing contractor visibility and transaction logic.

const engagementPath='backend/contractor-profile-engagement.mjs';
let engagement=read(engagementPath);

assert(!engagement.includes('contractor-review-interactions.mjs'));

engagement=
  "import {setReviewLike,getReviewLikeState} from './contractor-review-interactions.mjs';\n"+
  engagement;

engagement=replace(
  engagement,
  '  async function moderateReview(contractorId,id,status){',
  `  async function reviewLike(slug,id,userId,liked){
    ready();
    validateId(id);

    return transaction(async(query)=>{
      const owner=await resolveOwner(query,slug);
      return setReviewLike(query,owner,id,userId,liked);
    });
  }

  async function reviewLikeState(slug,id,userId=null){
    ready();
    validateId(id);

    return transaction(async(query)=>{
      const owner=await resolveOwner(query,slug);
      return getReviewLikeState(query,owner,id,userId);
    });
  }

  async function moderateReview(contractorId,id,status){`
);

const exportPattern=/return\s*\{\s*(?=[^{}]*\bsubmitMessage\b)(?=[^{}]*\bsubmitReview\b)/g;
const exportsFound=[...engagement.matchAll(exportPattern)];

assert(
  exportsFound.length===1,
  'Unable to locate unique engagement service export'
);

engagement=engagement.replace(
  exportPattern,
  'return {reviewLike,reviewLikeState,'
);

staged.set(engagementPath,engagement);

// Add authenticated public review interaction endpoints.

const serverPath='backend/server.mjs';
let server=read(serverPath);

const routeAnchor=
  "    if(path==='/api/website-projects'&&method==='GET')return websiteProjects.publicCatalog();";

server=replace(
  server,
  routeAnchor,
  `    const reviewInteraction=/^\\\\/api\\\\/public-contractors\\\\/([a-z0-9-]{1,160})\\\\/reviews\\\\/([a-f0-9-]{36})\\\\/like$/.exec(path);

    if(reviewInteraction){
      if(method!=='GET'&&method!=='POST'){
        fail(405,'Method not allowed.');
      }

      const auth=req.headers.authorization??'';
      let viewer=null;

      if(typeof auth==='string'&&auth.startsWith('Bearer ')){
        viewer=await first(
          'SELECT users.* FROM sessions JOIN users ON users.id=sessions.user_id WHERE sessions.token=? AND sessions.expires>? AND users.blocked=0',
          digest(auth.slice(7)),Date.now()
        );
      }

      if(method==='GET'){
        return engagement.reviewLikeState(
          reviewInteraction[1],reviewInteraction[2],viewer?.id??null
        );
      }

      if(!viewer)fail(401,'Sign in to like reviews.');

      limitAuth(req,'review-like');

      const body=await readJson(req,1024);

      return engagement.reviewLike(
        reviewInteraction[1],
        reviewInteraction[2],
        viewer.id,
        body?.liked
      );
    }

${routeAnchor}`
);

staged.set(serverPath,server);

// Add actual like counts to profile review serialization.

const showcasePath='backend/contractor-showcase.mjs';
let showcase=read(showcasePath);

showcase=replace(
  showcase,
  "DATE_FORMAT(created_at,'%Y-%m-%d') AS createdAt\n       FROM contractor_profile_reviews",
  `DATE_FORMAT(created_at,'%Y-%m-%d') AS createdAt,
       (SELECT COUNT(*) FROM contractor_review_likes l
        WHERE l.contractor_id=contractor_profile_reviews.contractor_id
        AND l.review_id=contractor_profile_reviews.id) AS likeCount
       FROM contractor_profile_reviews`
);

staged.set(showcasePath,showcase);

// Preserve count in website profile parser.

const sourcePath='qualitycopilotwebsite/lib/contractor-source.ts';
let source=read(sourcePath);

source=replace(
  source,
  'businessReply: string; createdAt: string }[];',
  'businessReply: string; createdAt: string; likeCount: number }[];'
);

source=replace(
  source,
  '        createdAt: text(item?.createdAt),',
  `        createdAt: text(item?.createdAt),
        likeCount: count(item?.likeCount),`
);

staged.set(sourcePath,source);

// Write only after every existing-file anchor is verified.

for(const [path,content] of staged){
  fs.writeFileSync(path,content);
  console.log('UPDATED:',path);
}

console.log('QC093 backend integration complete.');