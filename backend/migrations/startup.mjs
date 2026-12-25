import {acquireMaintenanceLock,releaseMaintenanceLock} from '../database-backups.mjs';
import {runTimeClockMigration} from './contractor-time-clock.mjs';
import {runEmailCampaignsMigration} from './email-campaigns.mjs';
import {runTeamWorkspaceMigration} from './team-workspace.mjs';
import {runTeamTimeClockMigration} from './team-time-clock.mjs';
import {runTeamDeadlinesApplicationsMigration} from './team-deadlines-applications.mjs';
import {runServiceCatalogMigration,version as serviceCatalogVersion} from './service-catalog-lifecycle.mjs';
import {runContractorArchiveMigration,version as contractorArchiveVersion} from './contractor-archive.mjs';
import {runContractorProfileReviewsMigration,version as contractorProfileReviewsVersion} from './contractor-profile-reviews.mjs';
import {runContractorProjectTagsMigration,version as contractorProjectTagsVersion} from './contractor-project-tags.mjs';
import {runContractorProjectPhotoTitlesMigration,version as contractorProjectPhotoTitlesVersion} from './contractor-project-photo-titles.mjs';
import {runContractorMaterialsMigration,version as contractorMaterialsVersion} from './contractor-materials.mjs';
import {runServiceIconsMigration,version as serviceIconsVersion} from './service-icons.mjs';
import {runContractorProjectDriveMigration,version as contractorProjectDriveVersion} from './contractor-project-drive.mjs';
import {runContractorListCategoriesMigration,version as contractorListCategoriesVersion} from './contractor-list-categories.mjs';
import {runContractorProfileSlugHistoryMigration,version as contractorProfileSlugHistoryVersion} from './contractor-profile-slug-history.mjs';
import {runContractorProfileEngagementMigration,version as contractorProfileEngagementVersion} from './contractor-profile-engagement.mjs';
import {runContractorMainVideoMigration,version as contractorMainVideoVersion} from './contractor-main-video.mjs';
import {runContractorResourcesMigration,version as contractorResourcesVersion} from './contractor-resources.mjs';
import {runContractorAwardsMigration,version as contractorAwardsVersion} from './contractor-awards.mjs';
import {runContractorReviewInteractionsMigration,version as contractorReviewInteractionsVersion} from './contractor-review-interactions.mjs';
import {runContractorFeaturedListCategoryMigration,version as contractorFeaturedListCategoryVersion} from './contractor-featured-list-category.mjs';
import {runContractorCoverModeMigration,version as contractorCoverModeVersion} from './contractor-cover-mode.mjs';
import {
  ensureMigrationAudit,
  runAuditedMigration
} from './migration-audit.mjs';

// Explicitly reviewed migrations only. Never scan/run arbitrary SQL files.
export const startupMigrations=[
  {version:'013_contractor_time_clock',run:runTimeClockMigration},
  {version:'014_email_campaigns',run:runEmailCampaignsMigration},
  {version:'015_team_workspace',run:runTeamWorkspaceMigration},
  {version:'016_team_time_clock',run:runTeamTimeClockMigration},
  {version:'017_team_deadlines_applications',run:runTeamDeadlinesApplicationsMigration},
  {version:serviceCatalogVersion,run:runServiceCatalogMigration},
  {version:contractorArchiveVersion,run:runContractorArchiveMigration},
  {version:contractorProfileReviewsVersion,run:runContractorProfileReviewsMigration},
  {version:contractorProjectTagsVersion,run:runContractorProjectTagsMigration},
  {version:contractorProjectPhotoTitlesVersion,run:runContractorProjectPhotoTitlesMigration},
  {version:contractorMaterialsVersion,run:runContractorMaterialsMigration},
  {version:serviceIconsVersion,run:runServiceIconsMigration},
  {version:contractorProjectDriveVersion,run:runContractorProjectDriveMigration},
  {version:contractorListCategoriesVersion,run:runContractorListCategoriesMigration},
  {version:contractorProfileSlugHistoryVersion,run:runContractorProfileSlugHistoryMigration},
  {version:contractorProfileEngagementVersion,run:runContractorProfileEngagementMigration},
  {version:contractorMainVideoVersion,run:runContractorMainVideoMigration},
  {version:contractorResourcesVersion,run:runContractorResourcesMigration},
  {version:contractorAwardsVersion,run:runContractorAwardsMigration},
  {version:contractorReviewInteractionsVersion,run:runContractorReviewInteractionsMigration},
  {version:contractorFeaturedListCategoryVersion,run:runContractorFeaturedListCategoryMigration},
  {version:contractorCoverModeVersion,run:runContractorCoverModeMigration},
];
export async function runStartupMigrations(db,backups,{migrations=startupMigrations,log=console.log}={}){
  const c=await acquireMaintenanceLock(db,120);
  try{
    const [registry]=await c.query("SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='schema_migrations'");
    if(!registry.length)throw Error('Existing schema_migrations registry is required. Initialize a new database separately.');
    const [versions]=await c.query('SELECT version FROM schema_migrations');
    const applied=new Set(versions.map(r=>r.version));
    const pending=migrations.filter(m=>!applied.has(m.version));
    if(!pending.length){log('[Migrations] Reviewed startup migrations are up to date.');return {applied:[]};}
    const backup=await backups.snapshot(c);
    log('[Migrations] SQL backup completed: '+backup.id);
    if(backup?.id==null||!String(backup.id).trim()){
      throw Error('Database backup reference is missing. Migration stopped.');
    }

    await ensureMigrationAudit(c);

    const completed=[];

    for(const m of pending){
      await runAuditedMigration(c,db,m,backup.id);

      completed.push(m.version);

      log('[Migrations] Applied '+m.version+' · Backup '+backup.id);
    }
    return {applied:completed,backupId:backup.id};
  }finally{await releaseMaintenanceLock(c);}
}
