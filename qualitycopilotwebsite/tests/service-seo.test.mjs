import {test} from 'node:test';
import assert from 'node:assert/strict';
import {contractorServiceUrl,relevantProjects,jsonLd,sitemapEnabled} from '../lib/service-seo.ts';
test('sitemap is off unless explicitly enabled',()=>{
  const original=process.env.SITEMAP_ENABLED;
  try{delete process.env.SITEMAP_ENABLED;assert.equal(sitemapEnabled(),false);process.env.SITEMAP_ENABLED='false';assert.equal(sitemapEnabled(),false);process.env.SITEMAP_ENABLED='true';assert.equal(sitemapEnabled(),true);}
  finally{if(original===undefined)delete process.env.SITEMAP_ENABLED;else process.env.SITEMAP_ENABLED=original;}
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
