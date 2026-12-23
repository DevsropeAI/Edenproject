import { openDatabase } from './db.mjs';
import {contractorPublicProfilesReady} from './migrations/contractor-public-profiles.mjs';
import {contractorShowcaseReady} from './migrations/contractor-showcase.mjs';
import {websiteProjectsReady} from './migrations/website-projects.mjs';
import {timeClockReady} from './migrations/contractor-time-clock.mjs';
import {emailCampaignsReady} from './migrations/email-campaigns.mjs';
import {createEmailCampaigns,startEmailCampaignWorker} from './email-campaigns.mjs';
import {createTeamWorkspace,startTeamMailWorker} from './team-workspace.mjs';
import {createAgreementMailer} from './contractor-agreement-mail.mjs';
import {createBookingMailer} from './booking-emails.mjs';
import { configureDatabase } from './local-setup.mjs';
import { createApi } from './server.mjs';
import { createWalking } from './walking.mjs';
import { runWeeklyBookings } from './weekly-bookings.mjs';
import nodemailer from 'nodemailer';
import Stripe from 'stripe';
import { createPayments } from './payments.mjs';
import { createPhoneVerification } from './phone-verification.mjs';
import {createDatabaseBackups} from './database-backups.mjs';
import {runStartupMigrations} from './migrations/startup.mjs';
import {
  addressesReady,
  runAddressMigration,
  runLargeJobsDispatchMigration,
} from './migrations/runner.mjs';

const databaseUrl = await configureDatabase();
const { EDEN_SMTP_URL, EDEN_EMAIL_FROM } = process.env;
if (Boolean(EDEN_SMTP_URL) !== Boolean(EDEN_EMAIL_FROM)) {
  throw new Error('Configure both EDEN_SMTP_URL and EDEN_EMAIL_FROM to enable password reset.');
}
const mail = EDEN_SMTP_URL ? nodemailer.createTransport({url:EDEN_SMTP_URL,connectionTimeout:8000,greetingTimeout:8000,socketTimeout:10000}) : null;
const bookingMailer=mail?createBookingMailer(mail,EDEN_EMAIL_FROM,process.env.EDEN_ADMIN_EMAIL?.trim()||'info@qualitycopilot.ca'):null;

const { STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, EDEN_PAYMENT_RETURN_URL } = process.env;
const paymentConfig = [STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, EDEN_PAYMENT_RETURN_URL];
if (paymentConfig.some(Boolean) && !paymentConfig.every(Boolean)) throw new Error('Configure all Stripe checkout settings.');
const payments = STRIPE_SECRET_KEY ? createPayments(new Stripe(STRIPE_SECRET_KEY), STRIPE_WEBHOOK_SECRET, EDEN_PAYMENT_RETURN_URL) : undefined;

const port = Number(process.env.PORT ?? 3001);
// Production startup never seeds or recreates base business tables. New installs use db:init.
const db = await openDatabase(databaseUrl,{initialize:false});
const databaseBackups=createDatabaseBackups({db,databaseUrl});
try{await runStartupMigrations(db,databaseBackups);}catch(error){
  await db.end();
  console.error('[Migrations] Startup stopped before serving requests. '+(error.status?error.message:'Migration failed; check the database schema and backup configuration.'));
  process.exit(1);
}
const emailCampaigns=createEmailCampaigns({db,transport:mail,from:EDEN_EMAIL_FROM,enabled:await emailCampaignsReady(db),publicBase:process.env.EDEN_EMAIL_PUBLIC_API_URL||'https://backend.qualitycopilot.ca/api'});
const teamWorkspace=createTeamWorkspace({
  db,
  transport:mail,
  from:EDEN_EMAIL_FROM,
  appUrl:process.env.EDEN_TEAM_APP_URL||''
});
// Enable only after reviewing and approving the migration for this database.
if (process.env.EDEN_APPLY_ADDRESS_MIGRATION === 'true') await runAddressMigration(db);
const structuredAddresses = await addressesReady(db);
const [migrationTables] = await db.execute("SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='schema_migrations'");
const [pricingVersions] = migrationTables.length ? await db.execute("SELECT version FROM schema_migrations WHERE version='002_services_pricing'") : [[]];

if (process.env.EDEN_APPLY_LARGE_JOBS_MIGRATION === 'true') {
  if (pricingVersions.length !== 1) {
    throw new Error('Cannot apply large-job dispatch migration before services pricing migration 002 is applied.');
  }
  await runLargeJobsDispatchMigration(db);
}

const [largeJobsMigrationTables] = await db.execute("SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='schema_migrations'");
const [largeJobsVersions] = largeJobsMigrationTables.length
  ? await db.execute("SELECT version FROM schema_migrations WHERE version='004_large_jobs_dispatch'")
  : [[]];
const largeJobsDispatch = largeJobsVersions.length === 1;
const [categoryVersions] = migrationTables.length
  ? await db.execute("SELECT version FROM schema_migrations WHERE version='005_service_categories'") : [[]];
const [notificationVersions]=migrationTables.length?await db.execute("SELECT version FROM schema_migrations WHERE version='006_admin_notifications'"):[[]];
const [walkingVersions]=migrationTables.length?await db.execute("SELECT version FROM schema_migrations WHERE version='003_walking_shifts'"):[[]];
const walking=walkingVersions.length&&process.env.EDEN_ENABLE_WALKING!=='false'?createWalking(db):undefined;
const server = createApi({
  teamWorkspace,
  db,
  emailCampaigns,
  databaseBackups,
  structuredAddresses,
  servicesPricing: pricingVersions.length===1,
  serviceCategories: categoryVersions.length === 1,
  serviceLifecycle: true,
  contractorArchive: true,
  contractorProfileReviews: true,
  contractorProfileEngagement: migrationTables.length===1&&(await db.execute("SELECT version FROM schema_migrations WHERE version='028_contractor_profile_engagement'"))[0].length===1,
  contractorProjectTags: true,
  contractorProjectPhotoTitles: true,
  contractorMaterials: true,
  serviceIcons: true,
  contractorProjectDrive: true,
  contractorListCategories: true,
  contractorSlugHistory: true,
  contractorProjectYoutube:(await db.execute("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='contractor_showcase_projects' AND COLUMN_NAME='youtube_ids'"))[0].length===1,
  adminNotifications: notificationVersions.length === 1,
  contractorOnboarding:migrationTables.length===1&&(await db.execute("SELECT version FROM schema_migrations WHERE version='009_contractor_onboarding'"))[0].length===1,
  contractorPublicProfiles:await contractorPublicProfilesReady(db),
  contractorShowcase:await contractorShowcaseReady(db),
  websiteProjects:await websiteProjectsReady(db),
  timeTracking:await timeClockReady(db),
  sendContractorAgreement:mail?createAgreementMailer(mail,EDEN_EMAIL_FROM,process.env.EDEN_ADMIN_EMAIL?.trim()||'info@qualitycopilot.ca'):undefined,
  largeJobsDispatch,
  walking,
  payments,
  origins: (process.env.EDEN_ORIGINS ?? '').split(',').map(origin => origin.trim()),
  adminKey: process.env.EDEN_ADMIN_KEY,
  sendBookingQuotation: bookingMailer?.quotation,
  sendContractorAssignment: bookingMailer?.assignment,
  sendAdminDecision: bookingMailer?.decision,
  sendSalesFunnelLead: mail && process.env.EDEN_ADMIN_EMAIL?.trim() ? (id,lead) => mail.sendMail({
    from:EDEN_EMAIL_FROM, to:process.env.EDEN_ADMIN_EMAIL.trim(),
    subject:(lead.urgency==='urgent'?'Urgent: ':'')+'New Quality Pros estimate request',
    text:'Request '+id+'\nService: '+lead.service+'\nOpen Sales Funnel in Admin to review and follow up.'
  }) : undefined,
  phoneVerification: createPhoneVerification(process.env),
  sendPasswordReset: mail ? (email, code) => mail.sendMail({
    from: EDEN_EMAIL_FROM, to: email, subject: 'Reset your Quality Copilot password',
    text: 'Enter this code in Quality Copilot to choose a new password. The code expires in 20 minutes.\n\n' + code,
  }) : undefined,
}).listen(port, process.env.HOST ?? '0.0.0.0', () => {
  console.log('Quality Copilot API listening on port ' + port);
});
const stopEmailWorker=startEmailCampaignWorker(emailCampaigns);
const stopTeamMailWorker=startTeamMailWorker(teamWorkspace);
server.once('close',stopEmailWorker);
server.once('close',stopTeamMailWorker);
if(walking){
  let busy=false;
  const tick=async()=>{if(busy)return;busy=true;try{await walking.maintenance();}catch(e){console.error('Walking maintenance failed',e.code??e.name);}finally{busy=false;}};
  const timer=setInterval(tick,60000);timer.unref();
}
if (process.env.EDEN_ENABLE_WEEKLY_ORDERS === 'true') {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await runWeeklyBookings(db);
    } catch (error) {
      console.error('Weekly booking job failed', error.code ?? error.name);
    } finally {
      running = false;
    }
  };
  const interval = setInterval(tick, 60_000);
  server.once('close', () => clearInterval(interval));
  void tick();
}
