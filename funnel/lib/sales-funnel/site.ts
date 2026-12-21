import {funnelPrefix,type FunnelConfig,type Service} from './source';

function portfolioOrigin() {
  const fallback = 'https://qualitycopilot.ca';
  try {
    const url = new URL(process.env.QC_PUBLIC_WEBSITE_URL || fallback);
    return ['http:','https:'].includes(url.protocol) && !url.username && !url.password ? url.origin : fallback;
  } catch {
    return fallback;
  }
}

export function funnelPageResponse(request: Request, config: FunnelConfig, slug = '') {
  const url = new URL(request.url);
  const origin = new URL(process.env.SALES_FUNNEL_PUBLIC_URL || url.origin).origin;
  const body = request.method === 'HEAD' ? null : renderFunnel(config,slug,url.searchParams,origin);
  return new Response(body,{headers:{
    'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
    'Content-Type':'text/html; charset=utf-8','Referrer-Policy':'strict-origin-when-cross-origin',
    'Content-Security-Policy':"default-src 'self'; img-src 'self' https:; script-src 'self'; style-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  }});
}

const escape = (value: string = '') => value.replace(/[&<>"']/g,letter=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[letter] || letter));
const audiences = {
  homeowner:'Homeowners', 'property-manager':'Property managers', business:'Commercial businesses',
  'general-contractor':'General contractors', subcontractor:'Subcontracting partners',
};
const info: Record<string,string> = {
  enquiries:'Accepting enquiries', available:'Available', limited:'Limited availability',
  future:'Accepting future bookings', unavailable:'Currently unavailable',
};
const lines = (value: string) => value.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
const image = (src: string,alt: string,loading='lazy') => `<img src="${escape(src)}" alt="${escape(alt)}" loading="${loading}">`;
function options(values: string[]) {
  return values.map(value=>`<option>${escape(value)}</option>`).join('');
}
function choice(label: string,key: string,values: string[]) {
  return `<label>${label}<select name="answer_${key}"><option value="">Not sure yet</option>${options(values)}</select></label>`;
}
function answer(label: string,key: string) {
  return `<label>${label}<input name="answer_${key}" maxlength="250"></label>`;
}
function callbackQuote(config: FunnelConfig, slug: string, params: URLSearchParams) {
  return `<section class="quote quote-inline" id="quote" aria-labelledby="quote-heading">
  <div class="paper">
  <h2 id="quote-heading">Request snow removal</h2>
  <p class="quote-intro">Leave your contact details. Our team will call to confirm availability and give you an estimate.</p>
  <noscript>Enable JavaScript to request a callback.${config.phone?' Or call '+escape(config.phone)+'.':''}</noscript>
  <form id="quote-form">
  <input type="hidden" name="form" value="snow-callback">
  <input type="hidden" name="service" value="${escape(slug)}">
  <input type="hidden" name="customer" value="${escape(params.get('customer') || (slug==='commercial-snow-removal'?'business':''))}">
  <label>Phone<input type="tel" name="phone" autocomplete="tel" required maxlength="30"></label>
  <label>Email<input type="email" name="email" autocomplete="email" required maxlength="200"></label>
  <label class="urgent"><input type="checkbox" name="urgency" value="urgent"> I need urgent snow removal</label>
  <label class="trap" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label>
  <button type="submit">Request a callback <span aria-hidden="true">↗</span></button>
  </form>
  <p id="form-status" role="status" aria-live="polite"></p>
  <div id="confirmation" hidden><h2 tabindex="-1">Request received.</h2><p>Our team will call you about your snow removal request.</p><code></code></div>
  </div></section>`;
}

function quote(config: FunnelConfig,slug: string,params: URLSearchParams) {
  const audience = params.get('customer') || '';
  const serviceOptions = Object.entries(config.services).filter(([,item])=>item.availability!=='unavailable').map(([id,item])=>
    `<option value="${id}" data-kind="${escape(item.kind)}" data-question="${escape(item.questions)}" ${id===slug?'selected':''}>${escape(item.name)}</option>`).join('');
  if (!serviceOptions) return '';
  const customerField = `<label>I’m contacting you as<select name="customer" required>${Object.entries(audiences).map(([key,name])=>`<option value="${key}" ${audience===key?'selected':''}>${name}</option>`).join('')}</select></label>`;
  const locationField = '<label>Address or postal code<input name="location" required maxlength="200" placeholder="Enter address or postal code"></label>';
  const timingFields = `<label>Preferred date (optional)<input type="date" name="preferredDate"></label>
  <label>Timing<select name="urgency"><option value="flexible">Flexible</option><option value="soon">As soon as available</option><option value="urgent">Urgent request</option></select></label>`;
  const steps = ['Service','Location','Project','Contact'];
  return `<section class="quote wrap" id="quote" aria-labelledby="quote-heading">
  <div><h2 id="quote-heading">Tell us what you need.</h2><p>Share a few details so the Quality Pros team can review your request, confirm availability and follow up.</p></div>
  <div class="paper">
  <ol id="progress">${steps.map((item,index)=>`<li data-progress${index===0?' aria-current="step"':''}>${item}</li>`).join('')}</ol>
  <noscript>Enable JavaScript to send an estimate request.${config.phone?' You can also call '+escape(config.phone)+'.':''}</noscript>
  <form id="quote-form">
  <fieldset data-step><legend tabindex="-1">What can we help with?</legend>
  <label>Service<select name="service" required><option value="">Choose a service</option>${serviceOptions}</select></label>
  ${customerField}
  <label>Property type<select name="property" required><option value="">Choose a property type</option><option value="home">Home</option><option value="commercial">Commercial property</option><option value="multi-property">Multiple properties</option><option value="other">Other or not sure yet</option></select></label>
  <button type="button" data-next>Continue</button></fieldset>
  <fieldset data-step hidden><legend tabindex="-1">Where is the property?</legend>
  ${locationField}
  ${timingFields}
  <div class="buttons"><button type="button" data-back>Back</button><button type="button" data-next>Continue</button></div></fieldset>
  <fieldset data-step hidden><legend tabindex="-1">Tell us about the work.</legend>
  <div data-kind="snow">${choice('Areas to clear','area',['Driveway','Walkway or sidewalk','Parking lot','Multiple areas'])}${answer('Approximate property size (optional)','size')}${choice('Service frequency','frequency',['One-time','Recurring','Seasonal contract'])}${choice('Is salting needed?','salt',['Yes','No'])}${choice('Current arrangement','current',['New requirement','Existing contractor','Backup coverage'])}</div>
  <div data-kind="renovation">${answer('Rooms or areas (optional)','area')}${answer('Approximate budget range (optional)','budget')}</div>
  <div data-kind="outdoor">${answer('Approximate area (optional)','size')}${answer('Preferred materials (optional)','materials')}${answer('Approximate budget (optional)','budget')}${choice('Spring planning','spring',['Spring consultation','Later in the year'])}</div>
  <div data-kind="commercial">${answer('Property types and services (optional)','scope')}${answer('Desired service frequency (optional)','frequency')}</div>
  <div data-kind="managed">${answer('Number of properties and locations (optional)','properties')}${answer('Contract requirements (optional)','contract')}</div>
  <div data-kind="partner">${answer('Service territories (optional)','territory')}${answer('Expected project volume (optional)','volume')}${answer('Required subcontracting services (optional)','scope')}</div>
  <label data-extra hidden><span></span><input name="answer_extra" maxlength="250" disabled></label>
  <label>Project details<textarea name="requirements" required rows="4" maxlength="2000"></textarea></label>
  <label>Project photo (optional)<input name="photo" type="file" accept="image/jpeg,image/png,image/webp"><small>JPEG, PNG or WebP, up to 2 MB.</small></label>
  <div class="buttons"><button type="button" data-back>Back</button><button type="button" data-next>Continue</button></div></fieldset>
  <fieldset data-step hidden><legend tabindex="-1">How can we reach you?</legend>
  <label>Name<input name="name" autocomplete="name" required maxlength="120"></label>
  <label>Company (optional)<input name="company" autocomplete="organization" maxlength="160"></label>
  <label>Email<input name="email" type="email" autocomplete="email" required maxlength="200"></label>
  <label>Phone<input name="phone" type="tel" autocomplete="tel" required maxlength="30"></label>
  <label class="trap" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label>
  <p>By submitting, you’re asking Quality Pros to contact you about this request.</p>
  <div class="buttons"><button type="button" data-back>Back</button><button type="submit">Request estimate</button></div></fieldset>
  </form>
  <p id="form-status" role="status" aria-live="polite"></p>
  <div id="confirmation" hidden><h2 tabindex="-1">Request received.</h2><p>Keep this reference for your records.</p><code></code></div>
  </div></section>`;
}

export function renderFunnel(config: FunnelConfig,slug: string,params: URLSearchParams,origin: string) {
  const season = config.seasons[config.season];
  const service: Service | undefined = config.services[slug];
  const attribution = new URLSearchParams();
  for (const key of ['ref','utm_source','utm_medium','utm_campaign','utm_content','customer']) {
    const value=params.get(key);
    if (value) attribution.set(key,value.slice(0,150));
  }
  const link = (id='',audience='')=>{
    const query = new URLSearchParams(attribution);
    if (audience) query.set('customer',audience);
    const suffix = query.size ? '?'+query.toString() : '';
    return escape((id?funnelPrefix+'/'+id:'/')+suffix);
  };
  const audience = Object.hasOwn(audiences,params.get('customer')??'') ? params.get('customer') : null;
  const favourite = audience==='property-manager'||audience==='business' ? 'commercial-snow-removal'
    : audience==='general-contractor'||audience==='subcontractor' ? 'contractor-partnership' : 'residential-snow-removal';
  const snowLanding = !slug && !!config.services['snow-removal'];
  const snowHero = snowLanding || service?.kind==='snow';
  const offer = snowLanding ? config.services['snow-removal'] : service;
  const imageFor = (item: Service, id: string) => item.image || (item.kind==='snow'
    ? id==='commercial-snow-removal' ? '/sales-experiment/snow-plowing.webp'
      : id==='ice-management' ? '/sales-experiment/winter.webp' : '/sales-experiment/driveway-clearing.webp'
    : item.kind==='renovation'?'/images/kitchen.webp':item.kind==='outdoor'?'/images/garden.webp':season.image);
  const title = snowLanding ? 'Snow removal for homes & businesses' : service?.headline || season.title;
  const label = service?.name || (audience ? audiences[audience as keyof typeof audiences] : '');
  const description = snowLanding
    ? 'Get your driveway, walkways or parking lot cleared. Ask about one-time visits, recurring snow removal or a seasonal plan.'
    : service?.description || season.description;
  const heroImage = offer ? imageFor(offer,snowLanding?'snow-removal':slug) : season.image;
  const available = Object.keys(config.services);
  const hasQuote = service ? service.availability!=='unavailable' : available.some(id=>config.services[id].availability!=='unavailable');
  const selectedService = snowLanding ? ['property-manager','business'].includes(audience || '')
    ? 'commercial-snow-removal' : 'snow-removal' : slug;
  const quoteService = (snowLanding ? [selectedService,'snow-removal','residential-snow-removal','commercial-snow-removal'] : [selectedService])
    .find(id => config.services[id]?.kind === 'snow' && config.services[id].availability !== 'unavailable');
  const inlineQuote = !!quoteService;
  const cta = inlineQuote ? 'Request a callback' : offer?.cta || season.cta || config.cta || 'Get a Free Estimate';
  const snowOptions = ['residential-snow-removal','commercial-snow-removal','ice-management'];
  const snowDescriptions: Record<string,string> = {
    'residential-snow-removal':'Clear driveways, front steps and walkways around your home.',
    'commercial-snow-removal':'Plan snow clearing for parking lots and building entrances.',
    'ice-management':'Ask about salting high-traffic walkways and slippery areas.',
  };
  const card = (id:string) => {
    const item = config.services[id];
    return item ? `<a class="service-card" href="${link(id)}">${image(imageFor(item,id),'')}<span><strong>${escape(item.name)}</strong><small>${escape(snowDescriptions[id] || info[item.availability])}</small></span><b aria-hidden="true">↗</b></a>` : '';
  };
  const related = service?.kind==='snow'
    ? ['residential-snow-removal','commercial-snow-removal','ice-management'].filter(id=>id!==slug)
    : available.filter(id=>config.services[id].kind===service?.kind&&id!==slug).slice(0,3);
  const featured = [...new Set([...(audience?[favourite]:[]),...season.featured])];
  const featuredVisible = featured.filter(id=>config.services[id] && config.services[id].availability!=='unavailable');
  const second = service ? related : featuredVisible;
  const otherCards = snowHero
    ? second.filter(id=>config.services[id]?.kind!=='snow')
    : second;
  const showWinterPhoto = heroImage.startsWith('/sales-experiment/') && snowHero;
  const pageUrl = origin+(slug ? funnelPrefix+'/'+slug : '/');
  const banner=season.banner || config.banner;
  const portfolioSite = portfolioOrigin();
  const portfolioServices = snowHero ? [offer,...snowOptions.map(id=>config.services[id])] : [service];
  const portfolio = [...new Set(portfolioServices.flatMap(item=>lines(item?.portfolio || '')))]
    .filter(url=>/^\/(?!\/)[\w/.-]+$/.test(url)||/^https:\/\/[^\s<>]+$/.test(url))
    .map(url=>url.startsWith('/')?new URL(url,portfolioSite).href:url);
  const galleryPhotos = snowHero ? portfolio.filter(url=>/\.(?:avif|jpe?g|png|webp)(?:[?#]|$)/i.test(url)) : [];
  const projectLinks = portfolio.filter(url=>!galleryPhotos.includes(url));
  const faq = lines(service?.faq || '').map(line=>line.split('|')).filter(pair=>pair.length===2);
  return `<!doctype html><html lang="en-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escape((snowLanding ? 'Snow Removal for Homes & Businesses' : service?.name || 'Seasonal property services')+' | Quality Pros')}</title>
  <link rel="canonical" href="${escape(pageUrl)}"><meta name="description" content="${escape(service?.seo || description)}">
  <meta property="og:title" content="${escape(title)}"><meta property="og:description" content="${escape(service?.seo || description)}">
  <meta property="og:image" content="${escape(new URL(heroImage,origin).href)}">
  <link rel="stylesheet" href="/sales-experiment/site.css"><script src="/sales-experiment/quote.js" defer></script></head><body>
  <a class="skip" href="#main">Skip to content</a><header class="mast"><div class="wrap bar"><a class="brand" href="${link()}">Quality<span>Pros</span></a>
  <nav aria-label="Main navigation"><a href="${link('snow-removal')}">Snow removal</a><a href="${link('property-maintenance')}">Maintenance</a><a href="${link('kitchen-renovation')}">Renovations</a></nav>
  <a class="button small" href="${hasQuote?'#quote':link()}">${hasQuote?'Request an estimate':'See services'}</a></div></header>
  ${banner?`<p class="campaign">${escape(banner)}</p>`:''}
  <main id="main"><section class="hero wrap${snowHero?' snow-hero':''}${inlineQuote?' hero-with-quote':''}"><div class="hero-copy">${label?`<p class="eyebrow">${escape(label)}</p>`:''}<h1>${escape(title)}</h1>
  <p>${escape(description)}</p><div class="buttons">${hasQuote?`<a class="button" href="#quote">${escape(cta)} <span aria-hidden="true">↗</span></a>`:''}
  <a class="text-link" href="${snowHero?'#snow-gallery':service?link():'#services'}">${snowHero?'View snow removal gallery':service?'Browse all services':'Explore '+escape(config.season)+' services'} <span aria-hidden="true">↓</span></a></div>
  ${offer&&(service||['limited','future','unavailable'].includes(offer.availability))?`<p class="availability">${escape(info[offer.availability])}</p>`:''}
  ${snowLanding&&(offer?.areas||config.areas)?`<p class="availability">Service areas: ${escape(offer?.areas||config.areas)}</p>`:''}</div>
  ${quoteService?callbackQuote(config,quoteService,params):''}
  <figure class="hero-media">${image(heroImage,snowHero?'Snow removal service illustration':'Seasonal property and renovation inspiration','eager')}
  ${heroImage==='/sales-experiment/winter.webp'?'<figcaption>Snow clearing in Québec City · illustrative photo</figcaption>':''}
  ${showWinterPhoto&&heroImage!=='/sales-experiment/winter.webp'?'<figcaption>Illustrative service photo</figcaption>':''}
  ${!snowHero&&!service&&season.video?`<figcaption><a href="${escape(season.video)}">Watch seasonal video ↗</a></figcaption>`:''}</figure></section>
  ${snowHero?`<section class="section wrap" id="snow-gallery"><h2>Snow removal gallery</h2>
    <div class="services snow-gallery">${galleryPhotos.map(src=>`<figure><a href="${escape(src)}">${image(src,'Snow removal project photo')}</a></figure>`).join('')}
    ${snowOptions.filter(id=>config.services[id] && (config.services[id].image || !galleryPhotos.length)).map(id=>{
      const item=config.services[id];
      return `<figure>${image(imageFor(item,id),item.name)}<figcaption><a href="${link(id)}">${escape(item.name)}</a>${item.image?'':'<small>Illustrative photo</small>'}</figcaption></figure>`;
    }).join('')}</div>
    ${projectLinks.length?`<ul class="portfolio-links">${projectLinks.map((url,index)=>`<li><a class="text-link" href="${escape(url)}">View snow removal project ${index+1} ↗</a></li>`).join('')}</ul>`:''}</section>`:''}
  ${otherCards.length?`<section class="section wrap" id="services"><h2>${service?'Explore related services':'More '+escape(config.season)+' services'}</h2><div class="services">${otherCards.map(card).join('')}</div></section>`:''}
  ${snowLanding&&hasQuote?`<section class="section wrap winter-cta"><div><h2>Need snow cleared?</h2><p>Tell us which areas need clearing and when you need service.</p></div><a class="button" href="#quote">${escape(cta)} <span aria-hidden="true">↗</span></a></section>`:''}
  ${!service?`<section class="audiences"><div class="wrap"><h2>Who are you planning for?</h2><div class="audience-list">${Object.entries(audiences).map(([id,name])=>`<a href="${link(id==='homeowner'?'residential-snow-removal':id==='property-manager'?'property-maintenance':id==='business'?'commercial-snow-removal':'contractor-partnership',id)}">${name} <span aria-hidden="true">↗</span></a>`).join('')}</div></div></section>
    <section class="section wrap"><h2>Plan a spring project</h2><p>Share plans for landscaping, patios, driveways, retaining walls, decks or other outdoor work. We’ll review timing with you.</p><a class="text-link" href="${link('spring-booking')}">Explore spring bookings ↗</a></section>`:''}
  ${service&&lines(service.benefits).length?`<section class="section wrap"><h2>Service options</h2><ul>${lines(service.benefits).map(value=>`<li>${escape(value)}</li>`).join('')}</ul></section>`:''}
  ${!snowHero&&portfolio.length?`<section class="section wrap"><h2>Related projects</h2><ul>${portfolio.map((url,i)=>`<li><a class="text-link" href="${escape(url)}">View project ${i+1} ↗</a></li>`).join('')}</ul></section>`:''}
  ${service?`<section class="section wrap"><h2>Getting an estimate</h2><p>Tell us about the work, the property and your timeline. We’ll confirm scope and availability before quoting.</p>
  ${config.areas||service.areas?`<p>Service areas: ${escape(service.areas||config.areas)}</p>`:''}
  <details><summary>Can I request urgent or recurring service?</summary><p>Yes. Include your preferred schedule in the form so the team can check availability.</p></details>
  ${faq.map(([question,answer])=>`<details><summary>${escape(question)}</summary><p>${escape(answer)}</p></details>`).join('')}</section>`:''}
  ${hasQuote&&!inlineQuote?quote(config,slug,params):''}
  ${!service?`<section class="section wrap"${otherCards.length?'':' id="services"'}><h2>All services</h2><ul class="all-services">${available.map(id=>`<li><a href="${link(id)}">${escape(config.services[id].name)}</a></li>`).join('')}</ul></section>`:''}
  </main><footer><div class="wrap bar"><div class="brand">Quality<span>Pros</span></div>${config.phone?`<a href="tel:${escape(config.phone.replace(/[^+\d]/g,''))}">${escape(config.phone)}</a>`:''}<a href="${escape(portfolioSite)}/projects">Browse project portfolios ↗</a></div></footer>
  ${hasQuote?`<aside class="mobile-cta">${config.phone?`<a class="text-link" href="tel:${escape(config.phone.replace(/[^+\d]/g,''))}">Call Quality Pros</a>`:''}<a class="button" href="#quote">Request estimate ↗</a></aside>`:''}
  </body></html>`;
}
