import {cache} from 'react';
import {apiBase} from './contractor-source';
export type SiteAsset={id:string;title:string;mimeType:string;contractorSlug:string;active:boolean};
export const getSiteAssets=cache(async():Promise<{logo:SiteAsset|null;flyers:SiteAsset[]}>=>{try{const response=await fetch(apiBase()+'/public-site-assets',{cache:'no-store',signal:AbortSignal.timeout(5000)});if(!response.ok)throw Error('Assets unavailable');return await response.json();}catch{return {logo:null,flyers:[]};}});
export const siteAssetUrl=(id:string)=>'/site-assets/'+id;
