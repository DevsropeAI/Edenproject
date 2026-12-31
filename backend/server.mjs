import {createContractorOnboarding} from './contractor-onboarding.mjs';
import {createSubcontractorApplications} from './subcontractor-applications.mjs';
import {createAdminOperations} from './admin-operations.mjs';
import {createSalesFunnel} from './sales-funnel.mjs';
import {createContractorMaterials} from './contractor-materials.mjs';
import {contractorWorkspace} from './contractor-workspace.mjs';
import {createTimeClock} from './time-clock.mjs';
import {completeContractorTask,startContractorTask} from './contractor-task-completion.mjs';
import {ensureContractorPublicProfile} from './contractor-public-profile-identity.mjs';
import {createContractorPortfolio} from './contractor-portfolio.mjs';
import {createPublicContractors} from './public-contractor-profile.mjs';
import {contractorPortfolioRoute} from './contractor-portfolio-routes.mjs';
import {createContractorShowcase} from './contractor-showcase.mjs';
import {contractorShowcaseRoute,showcaseBodyLimit} from './contractor-showcase-routes.mjs';
import {createWebsiteProjects,websiteProjectsAdminRoute,websiteProjectsBodyLimit,websiteProjectFilePath} from './website-project-catalog.mjs';
import {contractorCountries} from './contractor-countries.mjs';
import {participantNotifications} from './participant-notifications.mjs';
import {createDecisionEmails} from './decision-emails.mjs';
import {customerRequestLocation} from './request-location.mjs';
import {createHomeContent} from './home-content.mjs';
import {createProjectHomeFeed} from './project-home-feed.mjs';
import {createContractorResources} from './contractor-resources.mjs';
import {createSiteAssets} from './site-assets.mjs';
import {questionSchema,saveQuestions,defaultQuestions} from './service-questions.mjs';
import {saveServiceImage,readServiceImage} from './service-images.mjs';
import {browserMapConfig} from './browser-map-config.mjs';
import {contractorActivity} from './contractor-activity.mjs';
import {liveJourneys} from './live-journeys.mjs';
import {createAdminBookingUpdates} from './admin-booking-updates.mjs';
import {pricingMode as resolvePricingMode,createRequestStore,adminProject} from './project-request.mjs';
import {validateWorkPin,saveWorkPin} from './work-pin.mjs';
import {assignLongTerm} from './long-term-dispatch.mjs';
import { image, marketplace } from './marketplace.mjs';
import { createGeocoding } from './geocoding.mjs';
import { createAddressStore } from './addresses.mjs';
import { createPricing } from './pricing.mjs';
import { catalogAdmin, contractorServices, importCatalogServices } from './catalog-routes.mjs';
import { categoryAdmin } from './service-categories.mjs';
import { createCustomerQuotations } from './customer-quotations.mjs';
import {createAdminNotifications} from './admin-notifications.mjs';
import {createAssignmentEmails} from './assignment-emails.mjs';
import { mapData, markerConfig } from './map-data.mjs';
import { createServer } from 'node:http';
import {pipeline} from 'node:stream/promises';
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const roles = new Set(['customer', 'contractor']);
const services = ['Snow removal', 'Lawn mowing', 'House cleaning'];

function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}

function field(body, key, max, required = true) {
  const value = typeof body[key] === 'string' ? body[key].trim() : '';
  if ((required && !value) || value.length > max) fail(400, 'Invalid ' + key + '.');
  return value;
}

function credentials(body, registering = false) {
  const email = field(body, 'email', 254).toLowerCase();
  const password = body.password;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || typeof password !== 'string' ||
      password.length < (registering ? 8 : 1) || password.length > 256) {
    fail(400, 'Enter a valid email address and password.');
  }
  return { email, password };
}

function contractorDetails(body, allowedServices = services) {
  const area = field(body, 'area', 150);
  const service = field(body, 'service', 80);
  if (!allowedServices.some(value => value.toLowerCase() === service.toLowerCase())) fail(400, 'Choose a supported primary service.');
  return { area, service };
}

function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  return salt + ':' + scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password, stored) {
  const salt = stored.split(':')[0];
  return timingSafeEqual(Buffer.from(hashPassword(password, salt)), Buffer.from(stored));
}

const digest = value => createHash('sha256').update(value).digest('hex');
const token = () => randomBytes(32).toString('hex');
const dummyHash = hashPassword('unused');

const requestBodies=new WeakMap();
async function readJson(req, limit = 16384) {
  let length = 0;
  const chunks = [];
  for await (const chunk of req) {
    length += chunk.length;
    if (length > limit) fail(413, 'Request is too large.');
    chunks.push(chunk);
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString());
    if (body && typeof body === 'object' && !Array.isArray(body)) {requestBodies.set(req,body);return body;}
  } catch {}
  fail(400, 'Send a JSON object.');
}

import {createContractorProfileEngagement} from './contractor-profile-engagement.mjs';

export function createApi({
  db,
  origins = [],
  adminKey,
  sendPasswordReset,
  sendSalesFunnelLead,
  sendBookingQuotation,
  sendContractorAssignment,
  sendAdminDecision,
  sendContractorAgreement,
  contractorOnboarding = false,
  contractorPublicProfiles = false,
  contractorShowcase = false,
  contractorMaterials = false,
  serviceIcons = false,
  contractorProjectYoutube = false,
  contractorProjectDrive = false,
  contractorListCategories = false,
  contractorSlugHistory = false,
  contractorProfileReviews = false,
  contractorProfileEngagement = false,
  contractorProjectTags = false,
  contractorProjectPhotoTitles = false,
  websiteProjects: websiteProjectsEnabled = false,
  timeTracking = false,
  emailCampaigns,
  teamWorkspace,
  databaseBackups,
  phoneVerification,
  payments,
  structuredAddresses = false,
  servicesPricing = false,
  serviceCategories = false,
  serviceLifecycle = false,
  contractorArchive = false,
  adminNotifications = false,
  largeJobsDispatch = false,
  walking,
  geocoding = createGeocoding(),
  pricing_mode = resolvePricingMode(),
} = {}) {
  const run = async (sql, ...args) => (await db.execute(sql, args))[0];
  const operations=createAdminOperations(db);
  const salesFunnel=createSalesFunnel(db,sendSalesFunnelLead);
  const subcontractorApplications=createSubcontractorApplications(db);
  const first = async (sql, ...args) => (await run(sql, ...args))[0];
  const addressStore = structuredAddresses ? createAddressStore(run, first) : null;
  const pricing = servicesPricing ? createPricing(db) : null;
  const requestStore=createRequestStore(db,servicesPricing);
  const projectHomeFeed=createProjectHomeFeed({db,photoTitles:contractorProjectPhotoTitles,projectTags:contractorProjectTags});
  const homeContent=createHomeContent(run,{hydrate:projectHomeFeed.hydrate});
  const contractorResources=createContractorResources(run);
  const siteAssets=createSiteAssets();
  const bookingUpdates=createAdminBookingUpdates(db);
  const quotations=createCustomerQuotations(db,sendBookingQuotation);
  const assignmentEmails=createAssignmentEmails(db,sendContractorAssignment);
  const decisionEmails=createDecisionEmails(db,sendAdminDecision);
  const notifications=adminNotifications?createAdminNotifications(db,{profileEngagement:contractorProfileEngagement&&contractorShowcase&&contractorProfileReviews}):null;
  const onboarding=createContractorOnboarding({db,run,first,image,enabled:contractorOnboarding,sendAgreement:sendContractorAgreement});
  const publicContractors=createPublicContractors({
    run,first,enabled:contractorPublicProfiles
  });

  const portfolio=createContractorPortfolio({
    db,
    enabled:contractorPublicProfiles,slugHistoryEnabled:contractorSlugHistory
  });
  const showcase=createContractorShowcase({
    db,enabled:contractorShowcase,reviewsEnabled:contractorProfileReviews,
    projectTagsEnabled:contractorProjectTags,projectPhotoTitlesEnabled:contractorProjectPhotoTitles,
    projectYoutubeEnabled:contractorProjectYoutube,projectDriveEnabled:contractorProjectDrive,
    listCategoriesEnabled:contractorListCategories,slugHistoryEnabled:contractorSlugHistory
  });
  const engagement=createContractorProfileEngagement({
    db,
    enabled:contractorProfileEngagement&&contractorShowcase&&contractorProfileReviews,
    slugHistoryEnabled:contractorSlugHistory
  });
  const materials=createContractorMaterials(db);
  const websiteProjects=createWebsiteProjects({db,enabled:websiteProjectsEnabled});
  const timeClock=createTimeClock(db,{enabled:timeTracking});
  const userById = id => first('SELECT * FROM users WHERE id = ?', id);
  const publicUser = ({ id, email, name, phone, role, customer, contractor, area, service, city_id }) => ({
    id, email, name, phone, role, area, service, cityId: city_id ?? null,
    roles: [...(customer ? ['customer'] : []), ...(contractor ? ['contractor'] : []), ...(role==='team_member'?['team_member']:[])],
  });
  const attempts = new Map();

  function limitAuth(req, scope = 'auth') {
    const ip = scope + ':' + req.socket.remoteAddress;
    const now = Date.now();
    for (const [address, attempt] of attempts) {
      if (attempt.until <= now) attempts.delete(address);
    }
    const attempt = attempts.get(ip) ?? { count: 0, until: now + 60_000 };
    attempts.set(ip, attempt);
    if (++attempt.count > 25) fail(429, 'Try again in a minute.');
  }

  async function registerAccount(body, adminCreated = false) {
      const { email, password } = credentials(body, true);
      const { role } = body;
      if (!roles.has(role)) fail(400, 'Choose an account role.');
      if(body.workPin!=null&&role!=='contractor')fail(400,'Work-location pins are for contractor accounts.');
      const workPin=body.workPin==null?null:validateWorkPin(body.workPin);
      const name = field(body, 'name', 100);
      const phone = field(body, 'phone', 35);
      if (phone.replace(/\D/g, '').length < 7) fail(400, 'Enter a valid phone number.');
      const catalog = role === 'contractor' && pricing ? await run('SELECT id, title FROM services WHERE active = 1 ORDER BY title') : null;
      const supplierOnly=adminCreated&&role==='contractor'&&body.supplierOnly===true;
      const { area, service } = supplierOnly ? {area:'',service:''} : role === 'contractor'
        ? contractorDetails(workPin?{...body,area:typeof body.area==='string'&&body.area.trim()?body.area:'Pinned work location'}:body, catalog?.map(row => row.title) ?? services) : { area: '', service: '' };
      const serviceIds = body.serviceIds ?? [];
      if (!Array.isArray(serviceIds) || serviceIds.length > 50 || serviceIds.some(id => typeof id !== 'string' || !id.length || id.length > 20) || new Set(serviceIds).size !== serviceIds.length) fail(400, 'Choose valid additional services.');
      if(supplierOnly&&serviceIds.length)fail(400,'A materials-only profile does not need assigned services.');
      if (serviceIds.length && role !== 'contractor') fail(400, 'Additional services are for contractor accounts.');
      if (serviceIds.length && !pricing) fail(503, 'Additional services are awaiting the services database update.');
      if (serviceIds.some(id => !catalog?.some(row => row.id === id))) fail(400, 'A selected service is unavailable.');
      if (body.workCity != null && role !== 'contractor') fail(400, 'Work city is for contractor accounts.');
      if (body.workCity != null && !addressStore) fail(503, 'City selection is awaiting the database update. Enter the service area manually.');
      if (phoneVerification && !adminCreated) {
        const code = field(body, 'phoneCode', 10);
        if (!/^\+[1-9]\d{7,14}$/.test(phone) || !/^\d{4,10}$/.test(code) || !await phoneVerification.check(phone, code)) {
          fail(400, 'Enter a valid SMS verification code.');
        }
      }
      const preparedProfile=adminCreated&&body.profile!=null?await onboarding.prepare(body):null;
      const retryId=adminCreated?body.registrationId:null;
      if(retryId!=null&&(typeof retryId!=='string'||!/^[a-f0-9]{64}$/.test(retryId)))fail(400,'Invalid registration reference.');
      const userId=retryId??token();
      try {
        if (body.workCity != null || serviceIds.length || workPin || preparedProfile) {
          const connection = await db.getConnection();
          try {
            await connection.beginTransaction();
            const transactionRun = async (sql, ...args) => (await connection.execute(sql, args))[0];
            const transactionFirst = async (sql, ...args) => (await transactionRun(sql, ...args))[0];
            const cityId = body.workCity != null ? await createAddressStore(transactionRun, transactionFirst).city(body.workCity) : null;
            for (const id of [...serviceIds].sort()) {
              if (!await transactionFirst('SELECT id FROM services WHERE id = ? AND active = 1 FOR UPDATE', id)) fail(400, 'A selected service is unavailable.');
            }
            if (body.workCity != null) await transactionRun(`
              INSERT INTO users (id, email, password, name, phone, role, customer, contractor, area, service, city_id)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `, userId, email, hashPassword(password), name, phone, role,
            Number(role === 'customer'), Number(role === 'contractor'), area, service, cityId);
            else await transactionRun(`
              INSERT INTO users (id, email, password, name, phone, role, customer, contractor, area, service)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `, userId, email, hashPassword(password), name, phone, role, Number(role === 'customer'), Number(role === 'contractor'), area, service);
            for (const id of serviceIds) await transactionRun('INSERT INTO contractor_services (user_id, service_id) VALUES (?, ?)', userId, id);
            if(workPin)await saveWorkPin(transactionRun,userId,workPin);
            if(preparedProfile){
              await onboarding.saveRegistration(transactionRun,userId,preparedProfile,serviceIds);
              if(contractorPublicProfiles){
                await ensureContractorPublicProfile(
                  transactionRun,userId,
                  preparedProfile.profile.businessName,contractorSlugHistory
                );
              }
            }
            await connection.commit();
          } catch (error) {
            await connection.rollback();
            throw error;
          } finally {
            connection.release();
          }
        } else await run(`
          INSERT INTO users (id, email, password, name, phone, role, customer, contractor, area, service)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, userId, email, hashPassword(password), name, phone, role, Number(role === 'customer'), Number(role === 'contractor'), area, service);
      } catch (error) {
        if (error.code === 'ER_DUP_ENTRY'){
          if(retryId&&await first('SELECT id FROM users WHERE id=? AND email=? AND contractor=1',retryId,email)){
            return {registered:true,id:retryId};
          }
          fail(409, 'An account already uses this email.');
        }
        throw error;
      }
      return { registered: true,...(adminCreated?{id:userId}:{}) };
  }

  async function route(req, path) {
    const method = req.method;
    if(path==='/api/sales-funnel'&&method==='GET')return salesFunnel.settings();
    if(path==='/api/sales-funnel/leads'&&method==='POST'){
      limitAuth(req,'sales-funnel');
      return salesFunnel.submit(await readJson(req,2_850_000));
    }
    if (method === 'POST' && path === '/api/payments/webhook' && payments) return payments.webhook(req, run, first);
    if (method === 'GET' && path === '/api/health') return { status: 'ok' };
    if (method === 'GET' && path === '/api/map-config') return markerConfig;
    if (method === 'GET' && path === '/api/services') {
      if (serviceCategories) return run(`SELECT s.id,s.title,s.price_cents AS priceCents,s.service_category,
        s.short_description AS description,s.image_url AS imageUrl,s.estimated_duration_minutes AS durationMinutes,
        s.minimum_price_cents AS minimumPriceCents,s.currency,s.category_id AS categoryId,c.name AS categoryName${serviceIcons?',s.icon_key AS iconKey':''}
        FROM services s LEFT JOIN service_categories c ON c.id=s.category_id WHERE s.active=1 ORDER BY c.name,s.title`);
      if (pricing) return run(`SELECT id,title,price_cents AS priceCents,service_category,
        short_description AS description,image_url AS imageUrl,estimated_duration_minutes AS durationMinutes,
        minimum_price_cents AS minimumPriceCents,currency${serviceIcons?',icon_key AS iconKey':''} FROM services WHERE active=1 ORDER BY title`);
      return run('SELECT id, title, price_cents AS priceCents'+(serviceIcons?', icon_key AS iconKey':'')+' FROM services WHERE active = 1 ORDER BY id');
    }
    if(method==='POST'&&path==='/api/subcontractor-applications'){
      limitAuth(req,'subcontractor-applications');
      return subcontractorApplications.submit(await readJson(req));
    }

    if (method === 'POST' && path === '/api/auth/password-reset/request') {
      limitAuth(req);
      if (!sendPasswordReset) fail(503, 'Password reset email is unavailable.');
      const email = field(await readJson(req), 'email', 254).toLowerCase();
      const account = await first('SELECT id FROM users WHERE email = ? AND blocked = 0', email);
      if (account) {
        const code = token();
        await run('DELETE FROM password_resets WHERE user_id = ? OR expires <= ?', account.id, Date.now());
        await run('INSERT INTO password_resets VALUES (?, ?, ?)', digest(code), account.id, Date.now() + 20 * 60_000);
        await sendPasswordReset(email, code);
      }
      return { accepted: true };
    }
    if (method === 'POST' && path === '/api/auth/password-reset/confirm') {
      limitAuth(req);
      const body = await readJson(req);
      const code = field(body, 'code', 64);
      if (!/^[a-f0-9]{64}$/.test(code) || typeof body.password !== 'string' || body.password.length < 8 || body.password.length > 256) {
        fail(400, 'Enter a valid reset code and new password.');
      }
      const password = hashPassword(body.password);
      const connection = await db.getConnection();
      try {
        await connection.beginTransaction();
        const [[reset]] = await connection.execute('SELECT user_id FROM password_resets WHERE token = ? AND expires > ? FOR UPDATE', [digest(code), Date.now()]);
        if (!reset) fail(400, 'The reset code expired or was already used.');
        await connection.execute('UPDATE users SET password = ? WHERE id = ?', [password, reset.user_id]);
        await connection.execute('DELETE FROM sessions WHERE user_id = ?', [reset.user_id]);
        await connection.execute('DELETE FROM password_resets WHERE user_id = ?', [reset.user_id]);
        await connection.commit();
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }
      return { changed: true };
    }
    if (method === 'GET' && path === '/api/auth/options') {
      return { pricing_mode, phoneVerification: Boolean(phoneVerification), contractorOfferDetails: true, contractorRegistrationServices: Boolean(pricing), contractorWorkPin: true };
    }
    if (method === 'GET' && path === '/api/auth/work-city-options') {
      limitAuth(req, 'city');
      return geocoding.capabilities;
    }
    if (method === 'GET' && ['/api/auth/work-city-search', '/api/auth/work-city-autocomplete', '/api/auth/work-city-place'].includes(path)) {
      limitAuth(req, 'city');
      const params = new URL(req.url, 'http://localhost').searchParams;
      params.set('type', 'city');
      return geocoding.lookup(
        path.endsWith('autocomplete') ? 'autocomplete' : path.endsWith('place') ? 'place' : 'search',
        params, 'registration:' + digest(req.socket.remoteAddress ?? 'unknown'),
      );
    }
    if (method === 'POST' && path === '/api/auth/phone-verification') {
      limitAuth(req);
      if (!phoneVerification) fail(503, 'SMS verification is unavailable.');
      const phone = field(await readJson(req), 'phone', 35);
      if (!/^\+[1-9]\d{7,14}$/.test(phone)) fail(400, 'Enter a phone number with its country code.');
      await phoneVerification.send(phone);
      return { sent: true };
    }
    if (method === 'POST' && path === '/api/auth/register') {
      limitAuth(req);
      return registerAccount(await readJson(req));
    }
    if (method === 'POST' && path === '/api/auth/login') {
      limitAuth(req);
      const { email, password } = credentials(await readJson(req));
      const user = await first('SELECT * FROM users WHERE email = ?', email);
      if (!verifyPassword(password, user?.password ?? dummyHash) || !user) fail(401, 'Incorrect email or password.');
      if (user.blocked) fail(403, 'This account is blocked.');
      const session = token();
      await run('DELETE FROM sessions WHERE expires <= ?', Date.now());
      await run('INSERT INTO sessions VALUES (?, ?, ?)', digest(session), user.id, Date.now() + 30 * 86400_000);
      return { token: session, user: publicUser(user) };
    }

    const publicProfile=/^\/api\/public-contractors\/([a-z0-9-]{1,160})(?:\/media\/([a-f0-9-]{36}))?$/.exec(path);

    const profileSubmission=/^\/api\/public-contractors\/([a-z0-9-]{1,160})\/(messages|reviews)$/.exec(path);
    if(profileSubmission){
      if(method!=='POST')fail(405,'Method not allowed.');
      limitAuth(req,'profile-submission');
      const body=await readJson(req,32768);
      if(profileSubmission[2]==='messages'){
        return engagement.submitMessage(profileSubmission[1],body);
      }
      return engagement.submitReview(profileSubmission[1],body);
    }

    const reviewInteraction=new RegExp('^/api/public-contractors/([a-z0-9-]{1,160})/reviews/([a-f0-9-]{36})/like$').exec(path);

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

    if(path==='/api/website-projects'&&method==='GET')return websiteProjects.publicCatalog();
    const material=/^\/api\/materials\/([a-f0-9-]{36})(\/order)?$/.exec(path);
    if(path==='/api/materials'&&method==='GET'){
      if(!contractorMaterials||!contractorShowcase)return {materials:[]};
      const slug=new URL(req.url,'http://localhost').searchParams.get('supplier');
      return materials.catalog(slug);
    }
    if(material&&contractorMaterials&&contractorShowcase){
      if(method==='GET'&&!material[2])return materials.get(material[1]);
      if(method==='POST'&&material[2]){
        limitAuth(req,'material-order');
        return materials.order(material[1],await readJson(req));
      }
    }
    if(path==='/api/public-contractors'&&method==='GET')return showcase.publicDirectory();
    if(path==='/api/public-contractors/location'&&method==='POST'){
      limitAuth(req,'pros-location');
      const body=await readJson(req);
      const lat=body?.lat,lng=body?.lng;
      if(typeof lat!=='number'||typeof lng!=='number'||!Number.isFinite(lat)||
        !Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180) fail(400,'Choose valid coordinates.');
      const params=new URLSearchParams({lat:lat.toFixed(2),lng:lng.toFixed(2)});
      const place=await geocoding.lookup(
        'reverse',params,'pros:'+digest(req.socket.remoteAddress??'unknown')
      );
      return {city:place?.city??''};
    }
    if(publicProfile&&method==='GET'&&contractorShowcase&&!publicProfile[2]){
      return showcase.publicProfile(publicProfile[1]);
    }
    if(publicProfile&&method==='GET'){
      return publicProfile[2]
        ?publicContractors.media(publicProfile[1],publicProfile[2])
        :publicContractors.profile(publicProfile[1]);
    }

    const authorization = req.headers.authorization ?? '';
    if(path==='/api/public-site-assets'&&method==='GET')return siteAssets.list();
    if (path.startsWith('/api/admin/')) {
      if (!adminKey || !timingSafeEqual(Buffer.from(digest(authorization)), Buffer.from(digest('Bearer ' + adminKey)))) {
        fail(401, 'Admin authentication required.');
      }
      const materialAdmin=/^\/api\/admin\/contractor-materials\/([a-f0-9]{64})(?:\/(items|orders)\/([a-f0-9-]{36})|\/(items|publish-all))?$/.exec(path);
      if(materialAdmin){
        if(!contractorMaterials)fail(503,'Materials require migration 023.');
        const [,owner,kind,id,create]=materialAdmin;
        if(method==='GET'&&!kind&&!create)return materials.admin(owner);
        if(method==='POST'&&create==='publish-all')return materials.publishAll(owner);
        if(method==='POST'&&(kind==='items'||create==='items'))return materials.save(owner,id,await readJson(req));
        if(method==='POST'&&kind==='orders')return materials.updateOrder(owner,id,(await readJson(req))?.status);
      }
      if(path==='/api/admin/site-assets'&&method==='GET')return siteAssets.list(true);
      const siteAsset=/^\/api\/admin\/site-assets(?:\/(logo|[a-f0-9-]{36}))?(\/file)?$/.exec(path);
      if(siteAsset&&method==='POST'&&!siteAsset[2])return siteAssets.save(siteAsset[1]??null,await readJson(req,14_500_000));
      if(siteAsset&&method==='GET'&&siteAsset[1]&&siteAsset[2]){const f=await siteAssets.file(siteAsset[1],true);return {mimeType:f.mimeType,data:f.bytes.toString('base64')};}
      if(path==='/api/admin/sales-funnel'){
        if(method==='GET')return {config:await salesFunnel.settings(),leads:await salesFunnel.leads()};
        if(method==='POST'){
          const body=await readJson(req,175_000);
          return body.action==='switch' ? salesFunnel.switchMode(body.enabled) : salesFunnel.saveSettings(body);
        }
      }
      const salesLead=/^\/api\/admin\/sales-funnel\/([a-f0-9-]{36})(\/photo)?$/.exec(path);
      if(salesLead){
        if(salesLead[2]&&method==='GET')return salesFunnel.photo(salesLead[1]);
        if(!salesLead[2]&&method==='POST')return salesFunnel.update(salesLead[1],await readJson(req));
      }
      if(path==='/api/admin/subcontractor-applications'){
        if(method==='GET'){
          return subcontractorApplications.list();
        }

        if(method==='POST'){
          return subcontractorApplications.updateStatus(await readJson(req));
        }

        fail(405,'Method not allowed.');
      }

      if(path==='/api/admin/team'){
        if(!teamWorkspace)fail(503,'Team workspace unavailable.');
        if(method==='GET')return teamWorkspace.snapshot();
        if(method==='POST')return teamWorkspace.admin(await readJson(req),hashPassword);
        fail(405,'Method not allowed.');
      }

      if(path==='/api/admin/project-management'){
        if(!teamWorkspace){
          fail(503,'Team workspace unavailable.');
        }

        if(method!=='GET'){
          fail(405,'Method not allowed.');
        }

        return teamWorkspace.permanentBoard();
      }

      const teamBoard=/^\/api\/admin\/team-board\/([a-f0-9]{64})$/.exec(path);
      if(teamBoard&&method==='GET'){
        if(!teamWorkspace)fail(503,'Team workspace unavailable.');
        return teamWorkspace.sharedBoard(teamBoard[1]);
      }

      if(path==='/api/admin/email'||path.startsWith('/api/admin/email/')){
        if(!emailCampaigns)fail(503,'Email campaigns require database migration 014.');
        return emailCampaigns.route({path,method,params:new URL(req.url,'http://localhost').searchParams,read:()=>readJson(req,path.endsWith('/contacts/import')?16_000_000:1_000_000)});
      }
      if(path==='/api/admin/backups'){
        if(!databaseBackups)fail(503,'Database backups are unavailable.');
        if(method==='GET')return databaseBackups.list();
        if(method==='POST'){const body=await readJson(req);if(body?.confirm!==true)fail(400,'Confirm creating a backup.');return body.mode==='incremental'?databaseBackups.createFull():databaseBackups.create();}
        fail(405,'Method not allowed.');
      }
      if(walking&&(path.startsWith('/api/admin/walking/')||path.endsWith('/door-to-door'))){
        const result=await walking.route({method,path,admin:true,body:method==='POST'?await readJson(req):{},params:new URL(req.url,'http://localhost').searchParams});
        if(result!==undefined)return result;
      }
      if(path==='/api/admin/contractor-resources'||path.startsWith('/api/admin/contractor-resources/'))return contractorResources.route({path,method,admin:true,read:()=>readJson(req,65536)});
      if(path==='/api/admin/home-content/project-catalog'&&method==='GET')return projectHomeFeed.catalogue(new URL(req.url,'http://localhost').searchParams);
      if(path==='/api/admin/home-content/project-posts'&&method==='POST')return projectHomeFeed.save(await readJson(req,300000));
      if(path.startsWith('/api/admin/home-content'))return homeContent.route({path,method,admin:true,read:()=>readJson(req,300000)});
      const questionAdmin=/^\/api\/admin\/services\/([A-Za-z0-9]{1,20})\/questions$/.exec(path);
      if(questionAdmin&&method==='GET')return {...await questionSchema(run,questionAdmin[1]),defaults:defaultQuestions};
      if(questionAdmin&&method==='POST')return saveQuestions(run,questionAdmin[1],await readJson(req,100000));
      if(method==='POST'&&path==='/api/admin/service-images')return saveServiceImage((await readJson(req,3_000_000)).image);
      if(method==='GET'&&path==='/api/admin/operations')return operations.list();
      if(path==='/api/admin/team-time-clock'&&method==='GET'){
        if(!teamWorkspace){
          fail(503,'Team workspace unavailable.');
        }

        return teamWorkspace.timeClock.list(
          null,
          new URL(req.url,'http://localhost').searchParams
        );
      }

      const approveTeamTime=
        /^\/api\/admin\/team-time-clock\/([a-f0-9-]{36})\/approve$/.exec(path);

      if(approveTeamTime&&method==='POST'){
        if(!teamWorkspace){
          fail(503,'Team workspace unavailable.');
        }

        return teamWorkspace.timeClock.approve(
          approveTeamTime[1]
        );
      }

      if(method==='GET'&&path==='/api/admin/time-clock')return timeClock.list(null,new URL(req.url,'http://localhost').searchParams);
      const approveTime=/^\/api\/admin\/time-clock\/([a-f0-9-]{36})\/approve$/.exec(path);
      if(method==='POST'&&approveTime)return timeClock.approve(approveTime[1]);
      const visibility=/^\/api\/admin\/contractors\/([a-f0-9]{64})\/workspace$/.exec(path);
      if(visibility&&method==='GET'){
        const target=await first('SELECT id,name,email FROM users WHERE id=? AND contractor=1 AND blocked=0',visibility[1]);
        if(!target)fail(404,'Subcontractor unavailable.');
        return contractorWorkspace(db,{...target,role:'contractor'});
      }
      const operation=/^\/api\/admin\/operations\/([1-9]\d*)$/.exec(path);
      if(operation&&method==='POST')return operations.mutate(Number(operation[1]),await readJson(req));
      if(method==='GET'&&path==='/api/admin/map') return {...await mapData(run,{role:'admin'}),browserMapConfig:browserMapConfig()};
      const activity=/^\/api\/admin\/contractors\/([a-f0-9]{64})\/activity$/.exec(path);
      if(method==='GET'&&activity)return contractorActivity(run,activity[1]);
      if(method==='GET'&&path==='/api/admin/live-journeys')return liveJourneys(run);
      if(path==='/api/admin/notifications'&&method==='GET')return notifications
        ? notifications.list(new URL(req.url,'http://localhost').searchParams.get('before'),new URL(req.url,'http://localhost').searchParams.get('category')??'all')
        : {enabled:false,items:[],counts:{},unread:0,hasMore:false,snapshotId:0};
      if(path==='/api/admin/notifications/read'&&method==='POST') {
        if(!notifications)fail(503,'Notification history is awaiting migration 006.');
        return notifications.read(await readJson(req));
      }
      if(path.startsWith('/api/admin/contractor-onboarding')||path.startsWith('/api/admin/contractor-subservices'))return onboarding.route({path,method,user:{role:'admin'},read:()=>readJson(req,8_000_000)});
      if(path==='/api/admin/website-projects'||path.startsWith('/api/admin/website-projects/')){
        return websiteProjectsAdminRoute({service:websiteProjects,path,method,read:()=>readJson(req,websiteProjectsBodyLimit(method,path))});
      }
      if(path.startsWith('/api/admin/contractor-showcase/')){
        return contractorShowcaseRoute({
          showcase,engagement,path,method,
          read:()=>readJson(req,showcaseBodyLimit(method,path))
        });
      }
      if(path.startsWith('/api/admin/contractor-portfolio/')){
        return contractorPortfolioRoute({
          portfolio,path,method,admin:true,
          read:()=>readJson(req,
            method==='POST'&&path.endsWith('/media')
              ?3000000:32768
          )
        });
      }
      if(method==='GET'&&path==='/api/admin/contractor-city-search')return geocoding.lookup('search',new URL(req.url,'http://localhost').searchParams,'admin-onboarding');
      if(method==='GET'&&path==='/api/admin/contractor-registration-options') {
        return {services:await run('SELECT id,title FROM services WHERE active=1 ORDER BY title'),countries:contractorCountries,onboardingEnabled:contractorOnboarding,subservices:contractorOnboarding?await run('SELECT id,service_id,name FROM contractor_subservices WHERE active=1 ORDER BY name'):[],browserMapConfig:browserMapConfig()};
      }
      const contractorCredentials=/^\/api\/admin\/contractors\/([a-f0-9]{64})\/credentials$/.exec(path);

      if(contractorCredentials){
        if(method!=='POST')fail(405,'Method not allowed.');

        const id=contractorCredentials[1];
        const body=await readJson(req,4096);
        const email=field(body,'email',254).toLowerCase();

        if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){
          fail(400,'Enter a valid email address.');
        }

        const changePassword=body.password!==undefined;

        if(changePassword&&(
          typeof body.password!=='string'||
          body.password.length<8||
          body.password.length>256
        )){
          fail(400,'Password must contain 8 to 256 characters.');
        }

        const password=changePassword?hashPassword(body.password):null;
        const connection=await db.getConnection();

        try{
          await connection.beginTransaction();

          const [[account]]=await connection.execute(
            'SELECT id,email,contractor FROM users WHERE id=? FOR UPDATE',
            [id]
          );

          if(!account||!account.contractor){
            fail(404,'Contractor unavailable.');
          }

          if(account.email===email&&!changePassword){
            await connection.commit();
            return {updated:false,email};
          }

          if(changePassword){
            await connection.execute(
              'UPDATE users SET email=?,password=? WHERE id=?',
              [email,password,id]
            );
          }else{
            await connection.execute(
              'UPDATE users SET email=? WHERE id=?',
              [email,id]
            );
          }

          await connection.execute(
            'DELETE FROM sessions WHERE user_id=?',[id]
          );

          await connection.execute(
            'DELETE FROM password_resets WHERE user_id=?',[id]
          );

          await connection.commit();

          return {updated:true,email};

        }catch(error){
          await connection.rollback();

          if(error.code==='ER_DUP_ENTRY'){
            fail(409,'An account already uses this email.');
          }

          throw error;

        }finally{
          connection.release();
        }
      }

      const contractorDelete=/^\/api\/admin\/contractors\/([a-f0-9]{64})$/.exec(path);
      if(method==='DELETE'&&contractorDelete){
        if(!contractorArchive)fail(503,'Contractor deletion requires migration 019.');
        const id=contractorDelete[1];
        const connection=await db.getConnection();
        try{
          await connection.beginTransaction();
          const [[account]]=await connection.execute(
            'SELECT contractor,contractor_archived_at FROM users WHERE id=? FOR UPDATE',[id]);
          if(!account||(!account.contractor&&!account.contractor_archived_at))fail(404,'Contractor unavailable.');
          if(account.contractor){
            await connection.execute(`UPDATE users SET contractor=0,contractor_archived_at=UTC_TIMESTAMP(6),
              blocked=IF(customer=1,blocked,1),role=IF(customer=1,'customer',role) WHERE id=?`,[id]);
            await connection.execute('DELETE FROM sessions WHERE user_id=?',[id]);
            await connection.execute('DELETE FROM password_resets WHERE user_id=?',[id]);
          }
          await connection.commit();
          return {deleted:true};
        }catch(error){
          await connection.rollback();
          throw error;
        }finally{connection.release();}
      }
      if(method==='POST'&&path==='/api/admin/contractors') {
        const body=await readJson(req,16_000_000);
        if(body.role!=null&&body.role!=='contractor')fail(400,'This form creates contractor accounts only.');
        if(typeof body.phone!=='string'||!/^\+?[0-9][0-9 ()-]*$/.test(body.phone.trim())||!/^\d{7,15}$/.test(body.phone.replace(/\D/g,'')))fail(400,'Enter a phone number with 7 to 15 digits.');
        return registerAccount({...body,role:'contractor'},true);
      }
      if (pricing) {
        const categoryResponse = await categoryAdmin({path,method,read:()=>readJson(req),run,enabled:serviceCategories});
        if (categoryResponse !== undefined) return categoryResponse;
      }
      if(pricing||(serviceLifecycle&&method==='DELETE')){
        if(method==='POST'&&path==='/api/admin/services/import'){
          if(!serviceIcons)fail(503,'Service import requires migration 024.');
          return importCatalogServices(db,(await readJson(req,100_000))?.services);
        }
        const response=await catalogAdmin({path,method,read:()=>readJson(req),run,db,categoriesEnabled:serviceCategories,serviceLifecycle,serviceIcons});
        if(response!==undefined)return response;
      }
      if (method === 'GET' && path === '/api/admin/dashboard') {
        const accounts = await run('SELECT * FROM users ORDER BY name');
        const record = user => ({ id: user.id, title: user.name, detail: user.email, status: user.blocked ? 'Blocked' : 'Active' });
        const contractorRows = largeJobsDispatch ? await run(`
          SELECT users.*, services.id AS primaryServiceId,
            CASE WHEN contractor_reviews.status='ApprovedV2' THEN 'Approved' WHEN contractor_reviews.status='Rejected' THEN 'Rejected' ELSE 'Pending' END AS verificationStatus
          FROM users
          LEFT JOIN services ON LOWER(services.title) = LOWER(users.service)${serviceLifecycle?' AND services.archived_at IS NULL':''}
          LEFT JOIN contractor_reviews ON contractor_reviews.user_id = users.id
          WHERE users.contractor = 1 ORDER BY users.name
        `) : accounts.filter(user => user.contractor);
        const additionalServiceRows = largeJobsDispatch
          ? await run('SELECT user_id, service_id FROM contractor_services')
          : [];
        const additionalServices = new Map();
        for (const row of additionalServiceRows) {
          const serviceIds = additionalServices.get(row.user_id) ?? [];
          serviceIds.push(row.service_id);
          additionalServices.set(row.user_id, serviceIds);
        }
        const contractors = contractorRows.map(user => ({
          ...record(user),
          doorToDoorEnabled: Boolean(user.door_to_door_enabled),
          area: user.area ?? '',
          cityId: user.city_id ?? null,
          verificationStatus: user.verificationStatus ?? 'Pending',
          serviceIds: [...new Set([
            user.primaryServiceId,
            ...(additionalServices.get(user.id) ?? []),
          ].filter(Boolean))],
        }));
        const orders=(await run(`SELECT id, status, details,version,contractor_id,assigned_contractor_id,dispatch_status,
            JSON_UNQUOTE(JSON_EXTRACT(details, '$.service')) AS service,
            JSON_UNQUOTE(JSON_EXTRACT(details, '$.total')) AS total
            FROM bookings ORDER BY id DESC`)).map(row => {
              const d=typeof row.details==='string'?JSON.parse(row.details):row.details??{};
              return ({
              id: String(row.id), title: (d.serviceTitle ?? row.service ?? 'Booking') + ' #' + row.id,
              detail: row.service + ' · ' +(d.pricingMode==='customer_budget'?'Customer budget: CAD '+(d.estimatedBudgetCents/100).toFixed(2):row.total==null?'Price not provided':'CAD '+row.total), status: row.status,
              version:row.version??0,bookingType:d.bookingType??'one_time',assigned:!!row.contractor_id || !!row.assigned_contractor_id,customerQuotation:d.customerQuotation??null,
              assignmentEmailStatus:d.assignmentEmail?.status??null,
              request:{...adminProject(d),service:d.service,serviceTitle:d.serviceTitle,property:d.property,notes:d.notes,scheduledDate:d.schedulePending?null:(d.scheduledDate??d.date),bookingType:d.bookingType??'one_time',adminUpdate:d.adminUpdate??null,customerQuotation:d.customerQuotation??null,adminUpdateHistory:d.adminUpdateHistory??[]},
            });});
        return {
          Map: [],
          Orders: orders.filter(record=>record.assigned),
          OneTimeJobs: orders.filter(record=>record.bookingType!=='long_term'&&!record.assigned&&!['completed','cancelled'].includes(record.status)),
          Customers: accounts.filter(user => user.customer).map(record),
          Contractors: contractors,
          Payments: payments ? await payments.adminList(run) : [],
          Services: (await run('SELECT * FROM services'+(serviceLifecycle?' WHERE archived_at IS NULL':'')+' ORDER BY title')).map(service => ({
            ...(serviceCategories ? { categoryId: service.category_id, categoriesEnabled: true } : {}),
            id: service.id, title: service.title, detail: 'CAD ' + (service.price_cents / 100).toFixed(2),
            description: service.short_description ?? '', imageUrl: service.image_url ?? '', iconKey: service.icon_key ?? '', durationMinutes: service.estimated_duration_minutes ?? 60, minimumPriceCents: service.minimum_price_cents ?? 0, priceCents: service.price_cents, service_category: service.service_category ?? 'small', status: service.active ? 'Active' : 'Inactive',
          })),
          Verification: await run(`SELECT users.id, users.name AS title, users.email AS detail,
            CASE WHEN contractor_reviews.status='ApprovedV2' THEN 'Approved' WHEN contractor_reviews.status='Rejected' THEN 'Rejected' ELSE 'Pending' END AS status, COUNT(DISTINCT CASE WHEN account_images.kind IN ('identification', 'insurance', 'license') THEN account_images.kind END) = 3 AS complete, GROUP_CONCAT(DISTINCT account_images.kind ORDER BY account_images.kind) AS documentKinds
            FROM users JOIN account_images ON account_images.user_id = users.id AND account_images.kind <> 'profile'
            LEFT JOIN contractor_reviews ON contractor_reviews.user_id = users.id
            WHERE users.contractor = 1 GROUP BY users.id, users.name, users.email, contractor_reviews.status`),
          LargeJobs: [], // Deprecated compatibility key; service categories no longer control dispatch.
          LongTermJobs: pricing ? (await run(`SELECT b.*, u.name AS customer_name, u.email AS customer_email
            FROM bookings b LEFT JOIN users u ON u.id=b.customer_id
            WHERE b.status='searching' AND b.contractor_id IS NULL AND b.assigned_contractor_id IS NULL
            AND JSON_UNQUOTE(JSON_EXTRACT(b.details, '$.bookingType'))='long_term' ORDER BY b.id DESC`)).map(row=>{
              const d=typeof row.details==='string'?JSON.parse(row.details):row.details;
              return {id:String(row.id),title:(d.serviceTitle??d.service)+' #'+row.id,
                detail:[row.customer_name,row.customer_email].filter(Boolean).join(' · '),
                address:d.property?.address??'',notes:d.notes??'',propertyNotes:d.property?.notes??'',measurements:d.property?.measurements??{},
                ...adminProject(d),version:row.version??0,service:d.service,serviceTitle:d.serviceTitle,adminUpdate:d.adminUpdate??null,customerQuotation:d.customerQuotation??null,property:d.property,scheduledDate:d.schedulePending?null:(d.scheduledDate??d.date),total:d.total,status:row.status};
            }) : [],
          Support: await run(`SELECT support.id, support.description AS title, users.email AS detail, support.status
            FROM support JOIN users ON users.id = support.user_id ORDER BY support.created_at DESC, support.id DESC`),
        };
      }
      const refund = /^\/api\/admin\/payments\/([a-f0-9-]{36})$/.exec(path);
      if (method === 'POST' && refund && payments) {
        const { status } = await readJson(req);
        return payments.reviewRefund(refund[1], status, run, first);
      }
      const service = /^\/api\/admin\/services\/(snow|lawn|cleaning)$/.exec(path);
      if (method === 'POST' && service) {
        const { status, priceCents } = await readJson(req);
        if (!['Active', 'Inactive'].includes(status) || !Number.isInteger(priceCents) || priceCents < 100 || priceCents > 1000000) {
          fail(400, 'Enter a valid service price and status.');
        }
        await run('UPDATE services SET active = ?, price_cents = ? WHERE id = ?'+(serviceLifecycle?' AND archived_at IS NULL':''), Number(status === 'Active'), priceCents, service[1]);
        return { status };
      }
      const verification = /^\/api\/admin\/verification\/([a-f0-9]{64})(?:\/(identification|insurance|license|reference))?$/.exec(path);
      if (verification) {
        const [, id, kind] = verification;
        if (method === 'GET' && kind) {
          const document = await first('SELECT data FROM account_images WHERE user_id = ? AND kind = ?', id, kind);
          if (!document) fail(404, 'Document unavailable.');
          return { image: document.data };
        }
        if (method === 'POST' && !kind) {
          const { status } = await readJson(req);
          if (!['Approved', 'Rejected'].includes(status)) fail(400, 'Choose a review decision.');
          const storedStatus=status==='Approved'?'ApprovedV2':status;
          const result = await run(`INSERT INTO contractor_reviews (user_id, status)
            SELECT users.id, ? FROM users JOIN account_images ON account_images.user_id = users.id
            WHERE users.id = ? AND users.contractor = 1 AND account_images.kind IN ('identification', 'insurance', 'license')
            GROUP BY users.id HAVING COUNT(*) = 3
            ON DUPLICATE KEY UPDATE status = ?`, storedStatus, id, storedStatus);
          if (!result.affectedRows) fail(409, 'Identification, insurance and licence are required.');
          return { status };
        }
      }
      const orderUpdate=/^\/api\/admin\/orders\/(\d+)\/update$/.exec(path);
      const completeReview=/^\/api\/admin\/orders\/(\d+)\/complete-review$/.exec(path);
      if(method==='POST'&&completeReview)return quotations.propose(Number(completeReview[1]),await readJson(req,6_000_000));
      if(method==='POST'&&orderUpdate)return quotations.propose(Number(orderUpdate[1]),await readJson(req,6_000_000));
      const quotationSend=/^\/api\/admin\/quotations\/(\d+)$/.exec(path);
      if(method==='POST'&&quotationSend){const body=await readJson(req);if(!Array.isArray(body.lineItems))fail(400,'Add quotation services.');return quotations.propose(Number(quotationSend[1]),body);}
      const resendQuotation=/^\/api\/admin\/orders\/(\d+)\/quotation-email$/.exec(path);
      if(method==='POST'&&resendQuotation)return quotations.resend(Number(resendQuotation[1]));
      if(method==='GET'&&path==='/api/admin/quotation-notifications') {
        const rows=await run("SELECT id,details FROM bookings WHERE status='searching' AND contractor_id IS NULL AND assigned_contractor_id IS NULL AND JSON_UNQUOTE(JSON_EXTRACT(details,'$.customerQuotation.status')) IN ('approved','rejected') ORDER BY id DESC LIMIT 50");
        return rows.map(row=>{const d=typeof row.details==='string'?JSON.parse(row.details):row.details;const q=d.customerQuotation;return {bookingId:row.id,bookingType:d.bookingType??'one_time',status:q.status,reviewedAt:q.reviewedAt};});
      }
      const order = /^\/api\/admin\/orders\/(\d+)$/.exec(path);
      if (method === 'POST' && order) {
        const { status } = await readJson(req);
        if (status !== 'cancelled') fail(400, 'Choose a valid order action.');
        const result = await run(`UPDATE bookings SET status = 'cancelled', version = version + 1,
          details = CASE WHEN JSON_UNQUOTE(JSON_EXTRACT(details, '$.adminUpdate.status')) = 'pending'
            THEN JSON_REMOVE(JSON_SET(details, '$.adminUpdate.status', 'withdrawn'), '$.adminUpdate.patch') ELSE details END
          WHERE id = ? AND status NOT IN ('completed', 'cancelled')`, order[1]);
        if (!result.affectedRows) fail(409, 'This booking cannot be cancelled.');
        return { status };
      }
      const dispatch = /^\/api\/admin\/dispatch\/(\d+)$/.exec(path);
      if (method === 'POST' && dispatch && pricing) {
        const id=Number(dispatch[1]);
        const result=await assignLongTerm(db,id,await readJson(req));
        let emailStatus;
        try{emailStatus=await assignmentEmails.send(id);}catch{emailStatus='failed';}
        return {...result,emailStatus};
      }
      const assignmentResend=/^\/api\/admin\/orders\/(\d+)\/assignment-email$/.exec(path);
      if(method==='POST'&&assignmentResend)return {emailStatus:await assignmentEmails.send(Number(assignmentResend[1]))};
      const match = /^\/api\/admin\/(accounts|support)\/([a-f0-9]{64})$/.exec(path);
      if (method === 'POST' && match) {
        const { status } = await readJson(req);
        const [, type, id] = match;
        const allowed = type === 'accounts' ? ['Active', 'Blocked'] : ['Open', 'In review', 'Resolved'];
        if (!allowed.includes(status)) fail(400, 'Invalid status.');
        const result = type === 'accounts'
          ? await run('UPDATE users SET blocked = ? WHERE id = ?'+(contractorArchive?' AND (contractor_archived_at IS NULL OR customer=1)':''), Number(status === 'Blocked'), id)
          : await run('UPDATE support SET status = ? WHERE id = ?', status, id);
        if (!result.affectedRows) fail(404, 'Record not found.');
        if (type === 'accounts' && status === 'Blocked') await run('DELETE FROM sessions WHERE user_id = ?', id);
        return { status };
      }
      fail(404, 'Endpoint not found.');
    }

    if(method==='GET'&&path==='/api/home-content/project-feed')return projectHomeFeed.feed(new URL(req.url,'http://localhost').searchParams);
    if(method==='GET'&&/^\/api\/home-content(?:\/[1-9]\d{0,9})?$/.test(path))return homeContent.route({path,method,publicRead:true});
    const session = digest(authorization.startsWith('Bearer ') ? authorization.slice(7) : '');
    const user = await first(`
      SELECT users.* FROM sessions JOIN users ON users.id = sessions.user_id
      WHERE sessions.token = ? AND sessions.expires > ? AND users.blocked = 0
    `, session, Date.now());
    if (!user) fail(401, 'Sign in to continue.');

    // Internal team members use the same authentication system, but
    // must never fall through to contractor/customer marketplace APIs.
    if(path==='/api/contractor-resources'||path.startsWith('/api/contractor-resources/'))return contractorResources.route({path,method,user});
    if(user.role==='team_member'){
      if(method==='GET'&&path==='/api/auth/me'){
        return publicUser(user);
      }

      if(method==='POST'&&path==='/api/auth/logout'){
        await run('DELETE FROM sessions WHERE token = ?',session);
        return {loggedOut:true};
      }

      if(!teamWorkspace){
        fail(503,'Team workspace unavailable.');
      }

      if(method==='GET'&&path==='/api/contractor-workspace'){
        return teamWorkspace.memberWorkspace(user);
      }

      if(path==='/api/contractor-time-clock'){
        if(method==='GET'){
          return teamWorkspace.timeClock.list(user);
        }

        if(method==='POST'){
          return teamWorkspace.timeClock.mutate(
            user,await readJson(req)
          );
        }

        fail(405,'Method not allowed.');
      }

      if(method==='GET'&&path==='/api/team-profile'){
        const workspace=await teamWorkspace.memberWorkspace(user);
        return workspace.account;
      }

      if(method==='GET'&&path==='/api/notifications'){
        return teamWorkspace.memberNotifications(user);
      }

      if(method==='POST'&&path==='/api/notifications/read'){
        return teamWorkspace.memberNotifications(
          user,
          await readJson(req)
        );
      }

      const teamTask=/^\/api\/contractor-workspace\/team-([a-f0-9-]{36})\/tasks\/([a-f0-9-]{36})\/(start|complete)$/.exec(path);

      if(teamTask&&method==='POST'){
        return teamWorkspace.progress(
          user,
          teamTask[1],
          teamTask[2],
          teamTask[3]==='start'?'in_progress':'completed'
        );
      }

      fail(403,'This feature is unavailable to team member accounts.');
    }
    if(path==='/api/contractor-workspace'&&method==='GET')return contractorWorkspace(db,user);
    if(path==='/api/contractor-time-clock'&&method==='GET')return timeClock.list(user);
    if(path==='/api/contractor-time-clock'&&method==='POST')return timeClock.mutate(user,await readJson(req));
    const completeTask=/^\/api\/contractor-workspace\/(\d+)\/tasks\/([^/]+)\/complete$/.exec(path);
    if(completeTask&&method==='POST')return completeContractorTask(db,user,Number(completeTask[1]),completeTask[2]);
    const startTask=/^\/api\/contractor-workspace\/(\d+)\/tasks\/([^/]+)\/start$/.exec(path);
    if(startTask&&method==='POST')return startContractorTask(db,user,Number(startTask[1]),startTask[2]);
    if(path==='/api/contractor-public-profile'&&method==='GET'){
      if(user.role!=='contractor')fail(403,'Switch to contractor mode.');
      if(!contractorPublicProfiles&&!contractorShowcase)return {profile:null};
      const identity=await first('SELECT slug,published FROM contractor_public_profiles WHERE contractor_id=?',user.id);
      if(!identity?.published)return {profile:null};
      return {profile:contractorShowcase
        ?await showcase.publicProfile(identity.slug)
        :await publicContractors.profile(identity.slug)};
    }
    if(path.startsWith('/api/home-content')||path==='/api/home-saved')return homeContent.route({path,method,user,read:()=>readJson(req)});
    if(path.startsWith('/api/contractor-onboarding'))return onboarding.route({path,method,user,read:()=>readJson(req,3_000_000)});
    if(path==='/api/contractor-portfolio'||path.startsWith('/api/contractor-portfolio/')){
      return contractorPortfolioRoute({
        portfolio,path,method,user,
        read:()=>readJson(req,32768)
      });
    }
    if(path==='/api/notifications'||path==='/api/notifications/read')return participantNotifications({method,user,run,read:()=>readJson(req)});
    if(path==='/api/request-location')return customerRequestLocation({method,user,run,read:()=>readJson(req)});
    const questionRead=/^\/api\/services\/([A-Za-z0-9]{1,20})\/questions$/.exec(path);
    if(questionRead&&method==='GET'){if(user.role!=='customer')fail(403,'Switch to customer mode.');return questionSchema(run,questionRead[1]);}
    if(walking&&path.startsWith('/api/walking/'))return walking.route({method,path,user,body:method==='POST'?await readJson(req,100000):{}});
    if(pricing&&method==='GET'&&path==='/api/contractor/map') {
      const offers=await marketplace({method:'GET',path:'/api/bookings',user,run,first,addressStore,pricing});
      return mapData(run,user,offers);
    }
    if (pricing && path==='/api/contractor/services') return contractorServices({method,user,read:()=>readJson(req),run,db});
    if (pricing && path==='/api/quotes' && method==='POST') return pricing.quote(user,await readJson(req));
    if (pricing && path==='/api/add-ons' && method==='GET') {
      if(user.role!=='customer')fail(403,'Switch to customer mode.');
      return run('SELECT id,service_id,name,price_cents FROM add_ons WHERE active=1 ORDER BY name');
    }

    if (path.startsWith('/api/geo/')) {
      if (!roles.has(user.role)) fail(403, 'Choose a customer or contractor account.');
      if (method !== 'GET') fail(405, 'Use a GET request.');
      if (path === '/api/geo/capabilities') return {
        ...geocoding.capabilities, structuredAddresses,
      };
      const kind = path.slice('/api/geo/'.length);
      if (!['search', 'autocomplete', 'reverse', 'place'].includes(kind)) fail(404, 'Endpoint not found.');
      return geocoding.lookup(kind, new URL(req.url, 'http://localhost').searchParams, user.id);
    }
    if (method === 'GET' && path === '/api/contractor/work-location') {
      if (user.role !== 'contractor') fail(403, 'Switch to contractor mode.');
      const city = addressStore && user.city_id
        ? await first('SELECT id, name, state, country, latitude, longitude FROM cities WHERE id = ?', user.city_id)
        : null;
      const preference=await first('SELECT details FROM preferences WHERE user_id = ?',user.id);
      const preferences=typeof preference?.details==='string'?JSON.parse(preference.details):preference?.details??{};
      return { area: user.area, city, workPin: preferences.workPin??null };
    }
    if (method === 'POST' && path === '/api/contractor/work-location') {
      if (user.role !== 'contractor') fail(403, 'Switch to contractor mode.');
      const body = await readJson(req);
      if(body.workPin!=null){const pin=validateWorkPin(body.workPin);await saveWorkPin(run,user.id,pin);return {saved:true,workPin:pin};}
      if (!addressStore) fail(503, 'Structured work locations are awaiting the database update. Your existing service area still works.');
      if (body.city == null) fail(400, 'Select a city or work-location pin.');
      const cityId = await addressStore.city(body.city);
      await run('UPDATE users SET city_id = ? WHERE id = ?', cityId, user.id);
      return { saved: true, cityId };
    }
    if (path === '/api/payments' && method === 'GET') {
      return { enabled: Boolean(payments), records: payments ? await payments.list(user, run) : [] };
    }
    const payment = /^\/api\/payments\/(\d+)$/.exec(path);
    if (method === 'POST' && payment) {
      if (!payments) fail(503, 'Online payments are unavailable.');
      return payments.customerAction(user, Number(payment[1]), await readJson(req), run, first);
    }
    if (method === 'GET' && path === '/api/auth/me') return publicUser(user);
    if (method === 'POST' && path === '/api/auth/logout') {
      await run('DELETE FROM sessions WHERE token = ?', session);
      return { signedOut: true };
    }
    if (method === 'POST' && path === '/api/auth/mode') {
      const body = await readJson(req);
      const { role } = body;
      if (!roles.has(role)) fail(400, 'Choose an account role.');
      if(role==='contractor'&&user.contractor_archived_at)fail(403,'This contractor profile was deleted.');
      if (role === 'contractor' && !user.contractor) {
        const activeServices = pricing ? await run('SELECT title FROM services WHERE active=1') : null;
        const { area, service } = contractorDetails(body, activeServices?.map(row=>row.title) ?? services);
        await run("UPDATE users SET contractor = 1, role = 'contractor', area = ?, service = ? WHERE id = ?"+(contractorArchive?' AND contractor_archived_at IS NULL':''), area, service, user.id);
      } else if (role === 'customer') {
        await run("UPDATE users SET customer = 1, role = 'customer' WHERE id = ?", user.id);
      } else {
        await run("UPDATE users SET role = 'contractor' WHERE id = ?"+(contractorArchive?' AND contractor_archived_at IS NULL':''), user.id);
      }
      return publicUser(await userById(user.id));
    }
    if (method === 'POST' && path === '/api/auth/profile') {
      const body = await readJson(req);
      const name = field(body, 'name', 100);
      const phone = field(body, 'phone', 35, false);
      if (phone && phone.replace(/\D/g, '').length < 7) fail(400, 'Enter a valid phone number.');
      await run('UPDATE users SET name = ?, phone = ? WHERE id = ?', name, phone, user.id);
      return publicUser(await userById(user.id));
    }
    if (method === 'DELETE' && path === '/api/auth/me') {
      const connection = await db.getConnection();
      try {
        await connection.beginTransaction();
        await connection.execute('DELETE FROM bookings WHERE customer_id = ?', [user.id]);
        await connection.execute(`UPDATE bookings SET status = 'cancelled', version = version + 1
          WHERE contractor_id = ? AND status NOT IN ('completed', 'cancelled')`, [user.id]);
        await connection.execute('DELETE FROM users WHERE id = ?', [user.id]);
        await connection.commit();
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }
      return { deleted: true };
    }
    if (path === '/api/support' && method === 'POST') {
      const description = field(await readJson(req), 'description', 1000);
      const id=token();
      await run('INSERT INTO support (id, user_id, description) VALUES (?, ?, ?)', id, user.id, description);
      return { submitted: true, id };
    }
    if (path === '/api/support' && method === 'GET') {
      return await run('SELECT id, description, status FROM support WHERE user_id = ? ORDER BY created_at DESC, id DESC', user.id);
    }
    if (method === 'GET' && path === '/api/contractor/verification') {
      if (user.role !== 'contractor') fail(403, 'Switch to contractor mode.');
      const review = await first('SELECT status FROM contractor_reviews WHERE user_id = ?', user.id);
      const documents = await run(
        "SELECT kind FROM account_images WHERE user_id = ? AND kind IN ('identification', 'insurance', 'license')", user.id,
      );
      return { status: documents.length!==3?'Incomplete':review?.status==='ApprovedV2'?'Approved':review?.status==='Rejected'?'Rejected':'Pending' };
    }
    const photo = /^\/api\/account-images\/(profile|identification|insurance|license|reference)$/.exec(path);
    if (photo) {
      const kind = photo[1];
      if (kind !== 'profile' && user.role !== 'contractor') fail(403, 'Switch to contractor mode.');
      if (method === 'GET') {
        const saved = await first('SELECT data FROM account_images WHERE user_id = ? AND kind = ?', user.id, kind);
        return { image: saved?.data ?? null };
      }
      if (method === 'POST') {
        const data = image((await readJson(req, 3_000_000)).image);
        if (data == null) {
          await run('DELETE FROM account_images WHERE user_id = ? AND kind = ?', user.id, kind);
        } else {
          await run(`INSERT INTO account_images (user_id, kind, data) VALUES (?, ?, ?)
            ON DUPLICATE KEY UPDATE data = ?`, user.id, kind, data, data);
        }
        if (['identification','insurance','license'].includes(kind)) await run('DELETE FROM contractor_reviews WHERE user_id = ?', user.id);
        return { saved: true };
      }
    }
    if (path === '/api/preferences') {
      if (method === 'GET') {
        const saved = await first('SELECT details FROM preferences WHERE user_id = ?', user.id);
        return typeof saved?.details === 'string' ? JSON.parse(saved.details) : saved?.details ?? {};
      }
      if (method === 'POST') {
        const body = await readJson(req);
        const allowed = {
          notifications: value => typeof value === 'boolean',
          available: value => typeof value === 'boolean' && user.role === 'contractor',
          snowProperty: value => user.role === 'customer' && (value === null || Number.isInteger(value)),
          threshold: value => user.role === 'customer' && [1, 2, 3, 4, 6].includes(value),
          opens: value => user.role === 'contractor' && Number.isInteger(value) && value >= 0 && value < 1440,
          closes: value => user.role === 'contractor' && Number.isInteger(value) && value >= 0 && value < 1440,
          radius: value => user.role === 'contractor' && Number.isInteger(value) && value >= 1 && value <= 100,
        };
        if (!Object.keys(body).length || Object.entries(body).some(([key, value]) => !Object.hasOwn(allowed, key) || !allowed[key](value))) {
          fail(400, 'Invalid preference.');
        }
        if (body.snowProperty != null && !await first('SELECT id FROM properties WHERE id = ? AND owner = ?', body.snowProperty, user.id)) {
          fail(404, 'Property unavailable.');
        }
        const details = JSON.stringify(body);
        await run(`INSERT INTO preferences (user_id, details) VALUES (?, ?)
          ON DUPLICATE KEY UPDATE details = JSON_MERGE_PATCH(details, ?)`, user.id, details, details);
        return { saved: true };
      }
    }
    const updateReview=/^\/api\/bookings\/(\d+)\/admin-update$/.exec(path);
    const quotationReview=/^\/api\/bookings\/(\d+)\/quotation$/.exec(path);
    if(method==='POST'&&quotationReview)return quotations.review(user,Number(quotationReview[1]),await readJson(req));
    if(method==='POST'&&updateReview)return bookingUpdates.review(user,Number(updateReview[1]),await readJson(req));
    const result = await marketplace({ method, path, user, run, first, addressStore, pricing, requestStore, pricing_mode, read: () => readJson(req, 3_000_000) });
    if (result !== undefined) return result;
    fail(404, 'Endpoint not found.');
  }

  const server = createServer(async (req, res) => {
    let finishMutation;
    const origin = req.headers.origin;
    res.setHeader('Vary', 'Origin');
    res.setHeader('Cache-Control', 'no-store');
    if (origin && (origins.includes(origin) || origins.includes('*'))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    }
    if (req.method === 'OPTIONS') {
      res.writeHead(204).end();
      return;
    }
    try {
      const path=new URL(req.url,'http://localhost').pathname;
      if(databaseBackups?.enterMutation&&!['GET','HEAD','OPTIONS'].includes(req.method)&&path!=='/api/admin/backups'){
        finishMutation=await databaseBackups.enterMutation();
      }
      const backupDownload=/^\/api\/admin\/backups\/([a-f0-9-]{36})\/download$/.exec(path);
      if(backupDownload&&req.method==='GET'){
        const authorization=req.headers.authorization??'';
        if(!adminKey||!timingSafeEqual(Buffer.from(digest(authorization)),Buffer.from(digest('Bearer '+adminKey))))fail(401,'Admin authentication required.');
        if(!databaseBackups)fail(503,'Database backups are unavailable.');
        const file=await databaseBackups.download(backupDownload[1],req.headers.range);
        res.writeHead(file.status??200,{'Content-Type':file.type||'application/sql','Content-Disposition':'attachment; filename="'+file.filename+'"','Content-Length':file.bytes,'X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store',
          'Accept-Ranges':'bytes',...(file.status===206?{'Content-Range':`bytes ${file.start}-${file.end}/${file.totalBytes}`}:{})});
        await pipeline(file.stream,res);return;
      }
      const unsubscribe=/^\/api\/email\/unsubscribe\/([a-f0-9]{64})$/.exec(path);
      if(unsubscribe&&['GET','POST'].includes(req.method)){
        if(!emailCampaigns?.enabled)fail(503,'Email preferences are temporarily unavailable.');
        if(req.method==='POST'){
          let size=0;for await(const chunk of req){size+=chunk.length;if(size>2048)fail(413,'Request too large.');}
          await emailCampaigns.unsubscribe(unsubscribe[1]);
        }
        const completed=req.method==='POST';
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; form-action 'self'; frame-ancestors 'none'"}).end('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Email preferences — Quality Copilot</title><body><h1>'+ (completed?'You are unsubscribed':'Unsubscribe from Quality Copilot marketing emails')+'</h1><p>'+(completed?'You will no longer receive these campaign emails.':'Choose Unsubscribe to stop receiving these emails. This does not affect essential messages about your account or orders.')+'</p>'+(completed?'':'<form method="POST"><button type="submit">Unsubscribe</button></form>')+'</body></html>');return;
      }
      if(req.method==='GET'&&path.startsWith('/api/service-images/')){
        const file=await readServiceImage(path);
        if(!file)fail(404,'Service image not found.');
        res.writeHead(200,{'Content-Type':file.type,'Cache-Control':'public, max-age=31536000, immutable','X-Content-Type-Options':'nosniff'}).end(file.bytes);return;
      }
      // Published website project photos and category images are sent as files.
      const projectFile=req.method==='GET'&&websiteProjectFilePath(path);
      if(projectFile){
        const file=projectFile[0]==='photo'
          ?await websiteProjects.photoFile(projectFile[1],{publicOnly:true})
          :await websiteProjects.categoryImage(projectFile[1]);
        res.writeHead(200,{'Content-Type':file.mimeType,'Content-Length':file.bytes.length,
          'Cache-Control':'public, max-age=300','X-Content-Type-Options':'nosniff'}).end(file.bytes);
        return;
      }
      // Public showcase images and videos are sent as files, not JSON.
      const siteAssetFile=req.method==='GET'&&/^\/api\/public-site-assets\/(logo|[a-f0-9-]{36})$/.exec(path);
      if(siteAssetFile){const file=await siteAssets.file(siteAssetFile[1]);res.writeHead(200,{'Content-Type':file.mimeType,'Content-Length':file.bytes.length,'X-Content-Type-Options':'nosniff','Content-Disposition':file.mimeType==='application/pdf'?'attachment; filename="flyer.pdf"':'inline','Cache-Control':'no-store'}).end(file.bytes);return;}
      const publicFile=req.method==='GET'&&contractorShowcase&&
        /^\/api\/public-contractors\/([a-z0-9-]{1,160})\/media\/([a-f0-9-]{36})$/.exec(path);
      if(publicFile){
        const file=await showcase.publicMedia(publicFile[1],publicFile[2]);
        res.writeHead(200,{'Content-Type':file.mimeType,'Content-Length':file.bytes.length,
          'Cache-Control':'public, max-age=300','X-Content-Type-Options':'nosniff'}).end(file.bytes);
        return;
      }
      const result = await route(req,path);
      if(req.method==='POST'){try{await decisionEmails(path,requestBodies.get(req),result);}catch(error){console.warn('[Quality Copilot Mail] decision recording failed',error.code??error.name);}}
      if(notifications&&['POST','DELETE'].includes(req.method)) {
        try{await notifications.mutation(path,req.method,requestBodies.get(req),result);}
        catch(error){console.warn('Admin notification recording failed',error.code??error.name);}
      }
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(result));
    } catch (error) {
      if(res.headersSent){res.destroy();return;}
      if (!error.status) console.error(error);
      res.writeHead(error.status ?? 500, { 'Content-Type': 'application/json' })
        .end(JSON.stringify({ message: error.status ? error.message : 'Something went wrong.' }));
    } finally {await finishMutation?.();}
  });

  return server;
}

