import {test} from 'node:test';
import assert from 'node:assert/strict';
import {contractorServiceUrl,relevantProjects,jsonLd,sitemapEnabled,searchIndexingEnabled,siteOrigin,absoluteUrl} from '../lib/service-seo.ts';
test('public origin defaults to qualitymaterials and remains configurable',()=>{
  const original=process.env.SITE_URL;
  try{delete process.env.SITE_URL;assert.equal(siteOrigin(),'https://qualitymaterials.ca');assert.equal(absoluteUrl('/winter-pro'),'https://qualitymaterials.ca/winter-pro');process.env.SITE_URL='https://future.example/path';assert.equal(siteOrigin(),'https://future.example');}
  finally{if(original===undefined)delete process.env.SITE_URL;else process.env.SITE_URL=original;}
});
test('sitemap is off unless explicitly enabled',()=>{
  const original=process.env.SITEMAP_ENABLED;
  const indexing=process.env.SEARCH_INDEXING_ENABLED;
  try{delete process.env.SEARCH_INDEXING_ENABLED;delete process.env.SITEMAP_ENABLED;assert.equal(searchIndexingEnabled(),false);assert.equal(sitemapEnabled(),false);process.env.SITEMAP_ENABLED='true';assert.equal(sitemapEnabled(),false);process.env.SEARCH_INDEXING_ENABLED='true';assert.equal(searchIndexingEnabled(),true);assert.equal(sitemapEnabled(),true);process.env.SITEMAP_ENABLED='false';assert.equal(sitemapEnabled(),false);}
  finally{if(original===undefined)delete process.env.SITEMAP_ENABLED;else process.env.SITEMAP_ENABLED=original;if(indexing===undefined)delete process.env.SEARCH_INDEXING_ENABLED;else process.env.SEARCH_INDEXING_ENABLED=indexing;}
});
const snow={id:'S012',title:'Snow Removal Services'};
test('service results link to existing profile sections without creating pages',()=>{
  assert.equal(contractorServiceUrl('green-life',snow),'/green-life#service-S012');
  assert.equal(contractorServiceUrl('green-life',{...snow,title:'Renamed'}),'/green-life#service-S012');
});
test('portfolio selects matching names, tags or explicitly selected list projects only',()=>{
  const c={projects:[{id:'1',name:'Driveway snow removal',tags:[]},{id:'2',name:'Lawn mowing',tags:[]},{id:'3',name:'Winter work',tags:['Snow Removal']},{id:'4',name:'Seasonal contract',tags:[]}],listCategories:[{name:'Snow Removal Services',projectIds:['4']}]};
  assert.deepEqual(relevantProjects(c,snow).map(p=>p.id),['1','3','4']);
  assert.deepEqual(relevantProjects(c,{id:'x',title:'Landscaping'}),[]);
});
test('structured data cannot break out of its script element',()=>{
  const value={name:'</script><script>alert(1)</script>'};
  assert.ok(!jsonLd(value).includes('<'));
  assert.deepEqual(JSON.parse(jsonLd(value)),value);
});
