import {createHash} from 'node:crypto';
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
const parse=v=>typeof v==='string'?JSON.parse(v):v??{};
const sections=['Orders','ServiceRequests','OneTimeJobs','LongTermJobs','Verification','Support','Payments','Map'];
const requestSection=(row,d)=>row.contractor_id||row.assigned_contractor_id?'Orders':'ServiceRequests';

export function createAdminNotifications(db,{profileEngagement=false}={}) {
  const run=async(sql,...args)=>(await db.execute(sql,args))[0];
  async function record(key,entity,target,section,title,message) {
    const digest=createHash('sha256').update(key).digest('hex');
    await run(`INSERT IGNORE INTO admin_notifications (dedupe_key,entity_type,target_id,section,title,message)
      SELECT ?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM admin_notifications WHERE dedupe_key=?)`,digest,entity,String(target),section,title,message,digest);
  }
  async function bookingEvents(row) {
    const d=parse(row.details),section=requestSection(row,d);
    if(d.customerDeleted)return;
    if(row.status==='searching'&&!row.contractor_id&&!row.assigned_contractor_id)
      await record('request:'+row.id,'booking',row.id,section,'New '+(d.bookingType==='long_term'?'long-term':'one-time')+' request #'+row.id,'Review the request and assign a contractor.');
    const q=d.customerQuotation;
    if(q?.id&&['approved','rejected'].includes(q.status))
      await record('quotation:'+q.id+':'+q.status,'booking',row.id,section,'Quotation '+q.status+' · Request #'+row.id,q.status==='approved'?'The customer approved the quotation.':'The customer rejected the quotation.');
  }
  let syncing;
  async function sync() {
    if(syncing)return syncing;
    syncing=(async()=>{
      const bookings=await run("SELECT id,status,details,contractor_id,assigned_contractor_id FROM bookings WHERE status='searching' OR JSON_UNQUOTE(JSON_EXTRACT(details,'$.customerQuotation.status')) IN ('approved','rejected')");
      for(const row of bookings)await bookingEvents(row);
      const documents=await run(`SELECT a.user_id,a.kind,SHA2(a.data,256) AS fingerprint FROM account_images a
        LEFT JOIN contractor_reviews r ON r.user_id=a.user_id WHERE a.kind IN ('identification','insurance','license') AND COALESCE(r.status,'Pending') IN ('Pending','Approved') ORDER BY a.user_id,a.kind`);
      const groups=new Map();
      for(const row of documents){const values=groups.get(row.user_id)??[];values.push(row.kind+':'+row.fingerprint);groups.set(row.user_id,values);}
      for(const [id,values] of groups)await record('verification:'+id+':'+values.join(','),'verification',id,'Verification','Contractor verification submitted','Review the contractor’s verification documents.');
      for(const row of await run("SELECT id,status FROM support WHERE status<>'Resolved'"))await record('support:'+row.id+':'+row.status,'support',row.id,'Support',row.status==='Open'?'New support request':'Support request updated','Status: '+row.status);
      for(const row of await run('SELECT id,booking_id,status FROM payment_orders'))await record('payment:'+row.id+':'+row.status,'payment',row.id,'Payments','Payment update · Booking #'+row.booking_id,'Status: '+row.status.replaceAll('_',' '));
      if(profileEngagement){
        for(const row of await run(`
          SELECT m.id,m.contractor_id,s.business_name AS businessName
          FROM contractor_profile_messages m
          LEFT JOIN contractor_showcase_profiles s ON s.contractor_id=m.contractor_id
          WHERE m.is_read=0
        `)){
          await record(
            'profile-message:'+row.contractor_id+':'+row.id,
            'profile_message',row.id,'Messages',
            ('New message · '+(row.businessName||'Contractor')).slice(0,180),
            'A customer sent a message through this contractor profile.'
          );
        }

        for(const row of await run(`
          SELECT m.id,m.contractor_id,s.business_name AS businessName
          FROM contractor_profile_review_submissions m
          LEFT JOIN contractor_showcase_profiles s ON s.contractor_id=m.contractor_id
          WHERE m.moderation_status='pending'
        `)){
          await record(
            'profile-review:'+row.contractor_id+':'+row.id,
            'profile_review',row.id,'Reviews',
            ('New review · '+(row.businessName||'Contractor')).slice(0,180),
            'A customer review is waiting for approval.'
          );
        }

        await run(`
          UPDATE admin_notifications n
          JOIN contractor_profile_messages m ON n.target_id=m.id
          SET n.read_at=COALESCE(n.read_at,NOW(6))
          WHERE n.entity_type='profile_message' AND m.is_read=1 AND n.read_at IS NULL
        `);

        await run(`
          UPDATE admin_notifications n
          JOIN contractor_profile_review_submissions m ON n.target_id=m.id
          SET n.read_at=COALESCE(n.read_at,NOW(6))
          WHERE n.entity_type='profile_review' AND m.moderation_status<>'pending' AND n.read_at IS NULL
        `);
      }
    })().finally(()=>{syncing=null;});
    return syncing;
  }
  // Resolve booking links and counts from current assignment, rather than the
  // panel in which the notification was originally created.
  const source=`FROM admin_notifications n LEFT JOIN bookings b ON n.entity_type='booking' AND BINARY CAST(b.id AS CHAR)=BINARY n.target_id`;
  const sectionSql=`CASE WHEN n.entity_type='booking' AND b.id IS NOT NULL THEN
    CASE WHEN b.contractor_id IS NOT NULL OR b.assigned_contractor_id IS NOT NULL THEN 'Orders'
      ELSE 'ServiceRequests' END ELSE n.section END`;
  return {
    sync,
    async list(before,category='all') {
      if(!['all','quotations','assignments','other'].includes(category))fail(400,'Invalid notification tab.');
      const categorySql=category==='quotations'?"AND n.title LIKE 'Quotation %'":category==='assignments'?"AND (n.title LIKE 'Contractor %request #%' OR n.title LIKE 'Job assignment %')":category==='other'?"AND n.title NOT LIKE 'Quotation %' AND n.title NOT LIKE 'Contractor %request #%' AND n.title NOT LIKE 'Job assignment %'":'';
      if(before!=null&&!/^\d{1,10}$/.test(String(before)))fail(400,'Invalid notification page.');
      await sync();
      const [snapshot]=await run('SELECT COALESCE(MAX(id),0) AS id FROM admin_notifications');
      const items=await run(`SELECT n.id,n.entity_type AS entity,n.target_id AS targetId,n.title,n.message,n.created_at AS createdAt,n.read_at AS readAt,${sectionSql} AS section ${source}
        WHERE n.id<=? ${categorySql} ${before!=null?'AND n.id<?':''} ORDER BY n.id DESC LIMIT 11`,snapshot.id,...(before!=null?[Number(before)]:[]));
      const counts=await run(`SELECT ${sectionSql} AS section,COUNT(DISTINCT CONCAT(n.entity_type,':',n.target_id)) AS count ${source} WHERE n.read_at IS NULL GROUP BY ${sectionSql}`);
      const [total]=await run('SELECT COUNT(*) AS n FROM admin_notifications WHERE read_at IS NULL');
      const menuCounts=Object.fromEntries(counts.map(row=>[row.section,Number(row.count)]));
      if(profileEngagement){
        const [[messages],[reviews]]=await Promise.all([
          run('SELECT COUNT(*) AS n FROM contractor_profile_messages WHERE is_read=0'),
          run("SELECT COUNT(*) AS n FROM contractor_profile_review_submissions WHERE moderation_status='pending'")
        ]);
        menuCounts.Messages=Number(messages.n);
        menuCounts.Reviews=Number(reviews.n);
      }
      return {enabled:true,items:items.slice(0,10),hasMore:items.length>10,snapshotId:snapshot.id,unread:Number(total.n),counts:menuCounts};
    },
    async read(body) {
      if(Array.isArray(body.ids)&&body.ids.length>0&&body.ids.length<=100&&body.ids.every(id=>Number.isInteger(id)&&id>0)) {
        await run(`UPDATE admin_notifications SET read_at=COALESCE(read_at,NOW(6)) WHERE id IN (${body.ids.map(()=>'?').join(',')})`,...body.ids);
      } else if(sections.includes(body.section)&&Array.isArray(body.targets)&&body.targets.length>0&&body.targets.length<=500&&body.targets.every(id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(id))&&Number.isInteger(body.throughId)&&body.throughId>=0) {
        await run(`UPDATE admin_notifications n LEFT JOIN bookings b ON n.entity_type='booking' AND BINARY CAST(b.id AS CHAR)=BINARY n.target_id
          SET n.read_at=COALESCE(n.read_at,NOW(6)) WHERE n.id<=? AND ${sectionSql}=? AND n.target_id IN (${body.targets.map(()=>'?').join(',')})`,body.throughId,body.section,...body.targets);
      } else fail(400,'Choose valid notifications to mark as read.');
      return {read:true};
    },
    async mutation(path,method,body,result) {
      if(!['POST','DELETE'].includes(method)||path.startsWith('/api/admin/notifications'))return;
      if(path==='/api/support'&&method==='POST'&&result?.id)
        await record('support:'+result.id+':Open','support',result.id,'Support','New support request','Status: Open');
      const quotation=/^\/api\/bookings\/(\d+)\/quotation$/.exec(path);
      if(quotation&&['approved','rejected'].includes(result?.status)) {
        const [row]=await run('SELECT id,status,details,contractor_id,assigned_contractor_id,version FROM bookings WHERE id=?',Number(quotation[1]));
        if(row)await record('quotation:'+body.revisionId+':'+result.status,'booking',row.id,requestSection(row,parse(row.details)),'Quotation '+result.status+' · Request #'+row.id,'The customer '+result.status+' the quotation.');
      }
      const booking=/^\/api\/bookings\/(\d+)(?:\/location)?$/.exec(path);
      if(booking&&['accept','decline','release','cancel'].includes(body?.action)) {
        const [row]=await run('SELECT id,status,details,contractor_id,assigned_contractor_id,version FROM bookings WHERE id=?',Number(booking[1]));
        if(row)await record('contractor-return:'+row.id+':'+row.version,'booking',row.id,requestSection(row,parse(row.details)),'Contractor '+(body.action==='accept'?'accepted':body.action==='decline'?'declined':'returned')+' request #'+row.id,body.action==='accept'?'The contractor accepted the assigned job. Open Orders to view it.':'The request is back in Service requests for reassignment.');
      }
      if(booking&&path.endsWith('/location')&&method==='POST') {
        const [row]=await run('SELECT contractor_id,assigned_at FROM bookings WHERE id=?',Number(booking[1]));
        if(row?.contractor_id)await record('location:'+booking[1]+':'+row.contractor_id+':'+String(row.assigned_at),'location',booking[1],'Map','Contractor sharing live location · Request #'+booking[1],'Open the map to follow this job’s live journey.');
        return;
      }
      if(path==='/api/bookings'||booking&&['decline','release','cancel'].includes(body?.action)||/^\/api\/bookings\/\d+\/quotation$/.test(path)||/^\/api\/account-images\/(identification|insurance)$/.test(path)||path==='/api/support'||path.includes('/payments/'))await sync();
    },
  };
}
