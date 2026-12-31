export type CategoryService={id:string;title:string};
export function normalizeService(value:unknown):string;
export function serviceKey(value:unknown):string;
export function canonicalServices<T extends CategoryService>(services:T[]):T[];
export function projectServiceTitles(project:{name:string;tags?:string[]},context?:{supplier?:boolean;junk?:boolean}):string[];
export function projectMatchesService(project:{name:string;tags?:string[]},service:{title:string},context?:{supplier?:boolean;junk?:boolean}):boolean;
