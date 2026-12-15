import {randomBytes,randomUUID} from 'node:crypto';
import {normalizeEmail,boundedText,importRows,validateTemplate,campaignMessage,classifyMailError} from './email-campaign-content.mjs';
const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
const uuid=value=>{if(typeof value!=='string'||!/^[a-f0-9-]{36}$/.test(value))fail(400,'Invalid record.');return value;};
const interval=value=>{if(!Number.isInteger(value)||value<1||value>86400)fail(400,'Choose an interval from 1 to 86,400 seconds.');return value;};
const counters=['pending','sending','sent','failed','unknown','skipped'];
export function createEmailCampaigns({db,transport,from,enabled=false,publicBase='https://backend.qualitycopilot.ca/api',now=Date.now}){
  const sender=normalizeEmail(typeof from==='string'?(from.match(/<([^>]+)>/)?.[1]??from):'');
  let base;
  try{const u=new URL(publicBase);if(u.protocol!=='https:'||u.username||u.password)throw Error();base=u.href.replace(/\/$/,'');}catch{base=null;}
  const configured=Boolean(transport&&sender==='info@qualitycopilot.ca'&&base);
  const ready=()=>{if(!enabled)fail(503,'Email campaigns require database migration 014.');};
  const query=async(sql,...args)=>(await db.execute(sql,args))[0];
  const first=async(sql,...args)=>(await query(sql,...args))[0];
  const transaction=async work=>{const c=await db.getConnection();try{await c.beginTransaction();const result=await work(c);await c.commit();return result;}catch(error){await c.rollback();throw error;}finally{c.release();}};
  async function settings(){return first('SELECT * FROM email_campaign_settings WHERE id=1');}
  async function overview(){
    ready();
    const [config,templates,campaigns,counts,usage]=await Promise.all([
      settings(),query('SELECT * FROM email_templates ORDER BY updated_at_ms DESC LIMIT 100'),
      query(`SELECT c.id,c.name,c.subject,c.status,c.interval_seconds,c.last_error,c.created_at_ms,c.next_send_at_ms,COUNT(r.id) AS total,${counters.map(s=>`COALESCE(SUM(r.status='${s}'),0) AS ${s}`).join(',')} FROM email_campaigns c LEFT JOIN email_campaign_recipients r ON r.campaign_id=c.id GROUP BY c.id,c.name,c.subject,c.status,c.interval_seconds,c.last_error,c.created_at_ms,c.next_send_at_ms ORDER BY c.created_at_ms DESC LIMIT 50`),
      query('SELECT status,COUNT(*) AS count FROM email_contacts GROUP BY status'),
      first("SELECT COUNT(*) AS count FROM email_campaign_recipients WHERE status IN ('sent','sending','unknown') AND rate_counted_at_ms>=?",now()-86400000)
    ]);
    return {settings:config,templates,campaigns,counts,usedLast24h:Number(usage.count),config:{sender:'info@qualitycopilot.ca',smtpConfigured:configured,publicBase:base},serverNow:now()};
  }
  async function contacts(params){
    ready();const page=Math.max(1,Math.min(100000,Number(params.get('page'))||1)),search=(params.get('q')??'').slice(0,200),status=params.get('status')??'all';
    const clauses=[],args=[];
    if(['active','unsubscribed','bounced'].includes(status)){clauses.push('status=?');args.push(status);}
    if(search){clauses.push('(email LIKE ? OR name LIKE ? OR company LIKE ?)');args.push(...Array(3).fill('%'+search+'%'));}
    const where=clauses.length?' WHERE '+clauses.join(' AND '):'';
    const [rows,total]=await Promise.all([query('SELECT id,email,name,company,source,status,created_at_ms FROM email_contacts'+where+' ORDER BY created_at_ms DESC,id LIMIT 100 OFFSET '+((page-1)*100),...args),first('SELECT COUNT(*) AS count FROM email_contacts'+where,...args)]);
    return {items:rows,total:Number(total.count),page,pageSize:100};
  }
  async function importContacts(body){
    if(body.permissionConfirmed!==true)fail(400,'Confirm you have permission to email these contacts.');
    const parsed=importRows(body.rows),source=boundedText(body.source??'Spreadsheet import','source',240),stamp=now();
    let added=0;
    await transaction(async c=>{
      for(let i=0;i<parsed.rows.length;i+=200){
        const batch=parsed.rows.slice(i,i+200);
        const values=batch.flatMap(row=>[randomUUID(),row.email,row.name,row.company,source,randomBytes(32).toString('hex'),stamp,stamp,stamp]);
        const [result]=await c.execute('INSERT IGNORE INTO email_contacts (id,email,name,company,source,unsubscribe_token,consent_at_ms,created_at_ms,updated_at_ms) VALUES '+batch.map(()=>'(?,?,?,?,?,?,?,?,?)').join(','),values);
        added+=result.affectedRows;
      }
    });
    return {added,duplicates:parsed.fileDuplicates+parsed.rows.length-added,invalid:parsed.invalidCount,invalidExamples:parsed.invalid};
  }
  async function saveTemplate(body){
    const value=validateTemplate(body),stamp=now(),id=body.id?uuid(body.id):randomUUID();
    if(body.id){const result=await query('UPDATE email_templates SET name=?,subject=?,body=?,updated_at_ms=? WHERE id=?',value.name,value.subject,value.body,stamp,id);if(!result.affectedRows)fail(404,'Template unavailable.');}
    else await query('INSERT INTO email_templates (id,name,subject,body,created_at_ms,updated_at_ms) VALUES (?,?,?,?,?,?)',id,value.name,value.subject,value.body,stamp,stamp);
    return {id,saved:true};
  }
  async function createCampaign(body){
    const name=boundedText(body.name,'campaign name',160,true),delay=interval(body.intervalSeconds),templateId=uuid(body.templateId);
    if(body.permissionConfirmed!==true)fail(400,'Confirm the selected recipients have permission to receive your email.');
    const clauses=["status='active'"],args=[];
    if(body.allMatching===true){const q=boundedText(body.search??'','search',200);if(q){clauses.push('(email LIKE ? OR name LIKE ? OR company LIKE ?)');args.push(...Array(3).fill('%'+q+'%'));}}
    else{if(!Array.isArray(body.recipientIds)||!body.recipientIds.length||body.recipientIds.length>10000)fail(400,'Select recipients first.');const ids=[...new Set(body.recipientIds.map(uuid))];clauses.push('id IN ('+ids.map(()=>'?').join(',')+')');args.push(...ids);}
    return transaction(async c=>{
      const [[template]]=await c.execute('SELECT * FROM email_templates WHERE id=?',[templateId]);if(!template)fail(404,'Template unavailable.');
      const id=randomUUID(),stamp=now();
      await c.execute("INSERT INTO email_campaigns (id,name,subject,body,interval_seconds,status,created_at_ms,updated_at_ms) VALUES (?,?,?,?,?,'draft',?,?)",[id,name,template.subject,template.body,delay,stamp,stamp]);
      const [result]=await c.execute("INSERT INTO email_campaign_recipients (id,campaign_id,contact_id,email,name,company,created_at_ms) SELECT UUID(),?,id,email,name,company,? FROM email_contacts WHERE "+clauses.join(' AND ')+' LIMIT 50001',[id,stamp,...args]);
      if(!result.affectedRows)fail(400,'No active recipients match this selection.');
      if(result.affectedRows>50000)fail(400,'Select no more than 50,000 contacts per campaign.');
      return {id,total:result.affectedRows,status:'draft'};
    });
  }
  async function changeCampaign(id,body){
    uuid(id);const action=body.action;
    if(!['start','pause','resume','cancel'].includes(action))fail(400,'Unknown campaign action.');
    if(['start','resume'].includes(action)){
      const config=await settings();
      if(!configured)fail(409,'Configure the existing SMTP sender as info@qualitycopilot.ca and a public HTTPS unsubscribe URL before sending.');
      if(!config.postal_address.trim())fail(409,'Save the business postal address in Email settings first.');
      if(config.halted)fail(409,'The sending worker is paused after an SMTP error. Fix the configuration and resume the worker.');
      if(body.confirmSend!==true)fail(400,'Confirm the campaign before starting delivery.');
    }
    return transaction(async c=>{
      const [[campaign]]=await c.execute('SELECT * FROM email_campaigns WHERE id=? FOR UPDATE',[id]);if(!campaign)fail(404,'Campaign unavailable.');
      const allowed=action==='start'?['draft']:action==='resume'?['paused']:action==='pause'?['running']:['draft','running','paused'];
      if(!allowed.includes(campaign.status))fail(409,'Refresh the campaign; this action is no longer available.');
      const status=action==='start'||action==='resume'?'running':action==='pause'?'paused':'cancelled';
      await c.execute('UPDATE email_campaigns SET status=?,next_send_at_ms=?,updated_at_ms=? WHERE id=?',[status,now(),now(),id]);
      if(status==='cancelled')await c.execute("UPDATE email_campaign_recipients SET status='skipped',last_error='Campaign cancelled' WHERE campaign_id=? AND status='pending'",[id]);
      return {status};
    });
  }
  async function campaignDetail(id,params){
    uuid(id);const page=Math.max(1,Math.min(100000,Number(params.get('page'))||1));
    const campaign=await first('SELECT * FROM email_campaigns WHERE id=?',id);if(!campaign)fail(404,'Campaign unavailable.');
    const rows=await query('SELECT email,name,status,attempts,last_error,sent_at_ms FROM email_campaign_recipients WHERE campaign_id=? ORDER BY created_at_ms,id LIMIT 100 OFFSET '+((page-1)*100),id);
    const total=await first('SELECT COUNT(*) AS count FROM email_campaign_recipients WHERE campaign_id=?',id);
    return {campaign,items:rows,page,total:Number(total.count)};
  }
  async function unsubscribe(token){
    ready();if(!/^[a-f0-9]{64}$/.test(token))fail(404,'This unsubscribe link is unavailable.');
    const contact=await first('SELECT id FROM email_contacts WHERE unsubscribe_token=?',token);if(!contact)fail(404,'This unsubscribe link is unavailable.');
    await query("UPDATE email_contacts SET status='unsubscribed',updated_at_ms=? WHERE id=?",now(),contact.id);
    return {unsubscribed:true};
  }
  async function tick(){
    if(!enabled||!configured)return;
    const c=await db.getConnection();let locked=false,inTransaction=false;
    try{
      const [[lock]]=await c.query("SELECT GET_LOCK('qc-email-campaign-worker',0) AS acquired");if(Number(lock.acquired)!==1)return;locked=true;
      const stamp=now();
      // A process may have died after SMTP accepted but before the result was saved.
      await c.execute("UPDATE email_campaign_recipients SET status='unknown',last_error='Worker interrupted; delivery outcome unknown. Not retried automatically.' WHERE status='sending' AND started_at_ms<?",[stamp-120000]);
      await c.beginTransaction();inTransaction=true;
      const [[config]]=await c.execute('SELECT * FROM email_campaign_settings WHERE id=1 FOR UPDATE',[]);
      if(!config||config.halted||Number(config.next_send_at_ms)>stamp||!config.postal_address.trim()){await c.commit();inTransaction=false;return;}
      const [[campaign]]=await c.execute("SELECT * FROM email_campaigns WHERE status='running' AND next_send_at_ms<=? ORDER BY next_send_at_ms,created_at_ms LIMIT 1 FOR UPDATE",[stamp]);
      if(!campaign){await c.commit();inTransaction=false;return;}
      const [[usage]]=await c.execute("SELECT COUNT(*) AS n,MIN(rate_counted_at_ms) AS first_at FROM email_campaign_recipients WHERE status IN ('sent','sending','unknown') AND rate_counted_at_ms>=?",[stamp-86400000]);
      if(Number(usage.n)>=Number(config.daily_limit)){
        await c.execute("UPDATE email_campaign_settings SET next_send_at_ms=?,last_error='Daily campaign limit reached; queue will continue automatically.' WHERE id=1",[Number(usage.first_at)+86400001]);
        await c.commit();inTransaction=false;return;
      }
      await c.execute("UPDATE email_campaign_recipients r JOIN email_contacts e ON e.id=r.contact_id SET r.status='skipped',r.last_error='Recipient unsubscribed or suppressed' WHERE r.campaign_id=? AND r.status='pending' AND e.status<>'active'",[campaign.id]);
      const [[job]]=await c.execute("SELECT r.*,e.unsubscribe_token FROM email_campaign_recipients r JOIN email_contacts e ON e.id=r.contact_id WHERE r.campaign_id=? AND r.status='pending' AND r.next_attempt_at_ms<=? AND e.status='active' ORDER BY r.created_at_ms,r.id LIMIT 1 FOR UPDATE",[campaign.id,stamp]);
      if(!job){
        const [[remaining]]=await c.execute("SELECT COUNT(*) AS n FROM email_campaign_recipients WHERE campaign_id=? AND status IN ('pending','sending')",[campaign.id]);
        if(!Number(remaining.n))await c.execute("UPDATE email_campaigns SET status='completed',updated_at_ms=? WHERE id=? AND status='running'",[stamp,campaign.id]);
        else await c.execute('UPDATE email_campaigns SET next_send_at_ms=? WHERE id=?',[stamp+1000,campaign.id]);
        await c.commit();inTransaction=false;return;
      }
      const slot=stamp+campaign.interval_seconds*1000;
      await c.execute("UPDATE email_campaign_recipients SET status='sending',attempts=attempts+1,started_at_ms=? WHERE id=? AND status='pending'",[stamp,job.id]);
      await c.execute('UPDATE email_campaign_settings SET next_send_at_ms=? WHERE id=1',[slot]);
      await c.commit();inTransaction=false;
      const [[eligible]]=await c.execute("SELECT e.status AS contact_status,c.status AS campaign_status FROM email_contacts e JOIN email_campaigns c ON c.id=? WHERE e.id=?",[campaign.id,job.contact_id]);
      let outcome;
      if(eligible?.contact_status!=='active')outcome={status:'skipped',error:'Recipient unsubscribed or suppressed'};
      else if(eligible.campaign_status!=='running')outcome={status:'pending',error:'Campaign paused before send'};
      else{
        try{
          const result=await transport.sendMail(campaignMessage(campaign,job,config,{from,publicBase:base}));
          outcome=Array.isArray(result.accepted)&&result.accepted.some(e=>String(e).toLowerCase()===job.email)?{status:'sent'}:{status:'failed',error:'SMTP did not accept this recipient.'};
        }catch(error){outcome=classifyMailError(error,Number(job.attempts)+1);}
      }
      const finished=now(),next=finished+Math.max(campaign.interval_seconds*1000,outcome.cooldown??0);
      await c.execute('UPDATE email_campaign_recipients SET status=?,sent_at_ms=?,next_attempt_at_ms=?,last_error=? WHERE id=?',[outcome.status,outcome.status==='sent'?finished:null,outcome.retry?finished+(outcome.cooldown??30000*Math.max(1,Number(job.attempts)+1)):0,outcome.error??null,job.id]);
      if(outcome.bounce)await c.execute("UPDATE email_contacts SET status='bounced',updated_at_ms=? WHERE id=? AND status='active'",[finished,job.contact_id]);
      await c.execute('UPDATE email_campaigns SET next_send_at_ms=?,updated_at_ms=?,last_error=? WHERE id=?',[next,finished,outcome.error??null,campaign.id]);
      await c.execute('UPDATE email_campaign_settings SET next_send_at_ms=?,last_error=? WHERE id=1',[next,outcome.cooldown?outcome.error:null]);
      if(outcome.halt){await c.execute('UPDATE email_campaign_settings SET halted=1,last_error=? WHERE id=1',[outcome.error]);await c.execute("UPDATE email_campaigns SET status='paused' WHERE id=? AND status='running'",[campaign.id]);}
      await c.execute("UPDATE email_campaigns SET status='completed',updated_at_ms=? WHERE id=? AND status IN ('running','paused') AND NOT EXISTS (SELECT 1 FROM email_campaign_recipients WHERE campaign_id=? AND status IN ('pending','sending'))",[finished,campaign.id,campaign.id]);
    }catch(error){if(inTransaction)await c.rollback();throw error;}
    finally{try{if(locked)await c.query("SELECT RELEASE_LOCK('qc-email-campaign-worker')");}finally{c.release();}}
  }
  return {enabled,overview,contacts,unsubscribe,tick,
    async route({path,method,params,read}){
      ready();const suffix=path.slice('/api/admin/email'.length);
      if(method==='GET'&&suffix==='')return overview();
      if(method==='GET'&&suffix==='/contacts')return contacts(params);
      if(method==='POST'&&suffix==='/contacts/import')return importContacts(await read());
      if(method==='POST'&&suffix==='/templates')return saveTemplate(await read());
      if(method==='POST'&&suffix==='/campaigns')return createCampaign(await read());
      const match=/^\/campaigns\/([a-f0-9-]{36})$/.exec(suffix);
      if(match&&method==='GET')return campaignDetail(match[1],params);
      if(match&&method==='POST')return changeCampaign(match[1],await read());
      if(method==='POST'&&suffix==='/settings'){
        const b=await read(),name=boundedText(b.businessName,'business name',160,true),address=boundedText(b.postalAddress,'postal address',500,true),reply=normalizeEmail(b.replyTo);
        if(!reply)fail(400,'Enter a valid reply-to email address.');
        if(!Number.isInteger(b.dailyLimit)||b.dailyLimit<1||b.dailyLimit>50000)fail(400,'Choose a daily campaign limit between 1 and 50,000.');
        await query('UPDATE email_campaign_settings SET business_name=?,postal_address=?,reply_to=?,daily_limit=?,updated_at_ms=? WHERE id=1',name,address,reply,b.dailyLimit,now());return {saved:true};
      }
      if(method==='POST'&&suffix==='/worker/resume'){await query('UPDATE email_campaign_settings SET halted=0,last_error=NULL,next_send_at_ms=0 WHERE id=1');return {resumed:true};}
      fail(404,'Email action unavailable.');
    },
  };
}
export function startEmailCampaignWorker(service){
  if(!service.enabled)return ()=>{};
  let busy=false,stopped=false;
  const tick=async()=>{if(busy||stopped)return;busy=true;try{await service.tick();}catch(error){console.warn('[Email campaigns] worker error',error.code??error.name);}finally{busy=false;}};
  const timer=setInterval(tick,1000);timer.unref();
  return ()=>{stopped=true;clearInterval(timer);};
}
