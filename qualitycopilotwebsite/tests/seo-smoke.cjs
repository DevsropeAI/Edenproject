// Production-route verification against an isolated catalogue, never live data.
const {createServer}=require('node:http');
const {spawn}=require('node:child_process');
const assert=require('node:assert/strict');
const {chromium}=require('@playwright/test');
const snow={id:'S01',title:'Snow Removal Services',description:'Snow clearing for driveways.'};
const lawn={id:'S02',title:'Lawn Care'};
const id='11111111-1111-4111-8111-111111111111',photo='22222222-2222-4222-8222-222222222222';
let unavailable=false;
const profile={slug:'winter-pro',businessName:'Winter Pro',businessCategory:'Snow services',about:'A local winter maintenance team.',phone:'6475550123',serviceIds:['S01'],services:['Snow Removal Services'],areas:['Toronto'],projects:[{id,name:'Driveway snow removal',tags:['Snow Removal'],cover:photo,images:[photo]},{id:'33333333-3333-4333-8333-333333333333',name:'Unrelated lawn mowing',tags:['Lawn Care'],images:[]}],listCategories:[]};
const fixture=createServer((req,res)=>{
  res.setHeader('Content-Type','application/json');
  if(unavailable){res.statusCode=503;res.end('{}');return;}
  const path=new URL(req.url,'http://localhost').pathname;
  let value;
  if(path==='/api/services')value=[snow,lawn];
  else if(path==='/api/public-site-assets')value={logo:null,flyers:[{id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',title:'Winter Special',mimeType:'application/pdf',contractorSlug:'',active:true}]};
  else if(path==='/api/public-site-assets/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'){res.setHeader('Content-Type','application/pdf');res.end('%PDF-1.4\nfixture');return;}
  else if(path==='/api/public-contractors')value={professionals:[{slug:profile.slug,name:profile.businessName,serviceIds:['S01'],areas:['Toronto'],category:'Snow',hasLogo:false}],projects:[{id,slug:profile.slug,name:'Driveway snow removal',image:photo,tags:['Snow Removal']}]};
  else if(['/api/public-contractors/winter-pro','/api/public-contractors/old-business'].includes(path))value=profile;
  else if(path==='/api/website-projects')value={categories:[],projects:[]};
  else{res.statusCode=404;value={};}
  res.end(JSON.stringify(value));
});
(async()=>{
  await new Promise(resolve=>fixture.listen(3196,'127.0.0.1',resolve));
  const child=spawn(process.execPath,[require.resolve('next/dist/bin/next'),'start','--hostname','127.0.0.1','--port','3197'],{env:{...process.env,EDEN_API_URL:'http://127.0.0.1:3196/api',SITE_URL:'https://qualitymaterials.ca',SEARCH_INDEXING_ENABLED:'false',SITEMAP_ENABLED:'false',NEXT_DIST_DIR:process.env.NEXT_DIST_DIR||'.next-seo-check'},stdio:'ignore',windowsHide:true});
  let browser;
  const base='http://127.0.0.1:3197';
  try{
    let ready=false;for(let i=0;i<100;i++){try{if((await fetch(base+'/robots.txt')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,200));}assert.ok(ready,'Preview started');
    browser=await chromium.launch({channel:'chrome',headless:true});
    const page=await browser.newPage({viewport:{width:390,height:844}});
    const path='/winter-pro';
    const response=await page.goto(base+path);
    assert.equal(response.status(),200);
    assert.match(response.headers()['x-robots-tag'],/noindex/);
    assert.match(await page.locator('meta[name="robots"]').getAttribute('content'),/noindex/);
    assert.match(await page.title(),/Snow Removal Services/);
    assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),'https://qualitymaterials.ca'+path);
    assert.match(await page.locator('#service-S01').innerText(),/Driveway snow removal/);
    assert.ok(!(await page.locator('#service-S01').innerText()).includes('Unrelated lawn mowing'));
    const schema=JSON.parse(await page.locator('script[type="application/ld+json"]').innerText());
    assert.equal(schema.hasOfferCatalog.itemListElement[0].itemOffered.name,'Snow Removal Services');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    const raw=await (await fetch(base+path)).text();assert.ok(raw.includes('Driveway snow removal'),'Portfolio is server-rendered');
    for(const invalid of ['/winter-pro/services/lawn-care--S02','/winter-pro/services/unknown--X','/unpublished/services/snow-removal-services--S01'])assert.equal((await fetch(base+invalid)).status,404);
    const old=await fetch(base+'/old-business',{redirect:'manual'});assert.equal(old.status,308);assert.equal(old.headers.get('location'),path);
    assert.equal((await fetch(base+'/sitemap.xml')).status,404);
    assert.equal((await fetch(base+'/sitemaps/0')).status,404);
    assert.ok(!(await (await fetch(base+'/robots.txt')).text()).includes('Sitemap:'));
    await page.goto(base+'/services/S01');assert.ok(await page.locator('a[href="/winter-pro#service-S01"]').count()>0);
    await page.goto(base+'/');assert.ok(await page.locator('.topbar img[alt="Quality Materials"]').count()>0);assert.ok(await page.getByText('Winter Special',{exact:true}).count()>0);
    const flyer=await fetch(base+'/site-assets/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');assert.equal(flyer.headers.get('content-type'),'application/pdf');assert.ok(flyer.headers.get('content-disposition').includes('attachment'));
    unavailable=true;assert.equal((await fetch(base+'/sitemap.xml')).status,404);
    console.log('PASS: service assignment, public SSR, canonical metadata, relevant portfolio, mobile sizing, profile link, structured data, 404s, slug redirects, sitemap and catalogue outage.');
  }finally{await browser?.close();child.kill();await new Promise(resolve=>fixture.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
