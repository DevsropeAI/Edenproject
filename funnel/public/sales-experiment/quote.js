const form = document.querySelector('#quote-form');
if (form) {
  const steps = Array.from(form.querySelectorAll('fieldset[data-step]'));
  const progress = Array.from(document.querySelectorAll('[data-progress]'));
  const service = form.elements.service;
  const customer = form.elements.customer;
  const status = document.querySelector('#form-status');
  const campaign = Object.fromEntries(['ref','utm_source','utm_medium','utm_campaign','utm_content'].map(key=>[key,new URL(location.href).searchParams.get(key)||'']));
  campaign.landing = document.referrer && new URL(document.referrer).origin === location.origin
    ? new URL(document.referrer).pathname : location.pathname;
  const id = crypto.randomUUID();
  let step = 0;
  function questions() {
    const kind = service.selectedOptions[0]?.dataset.kind;
    for (const group of form.querySelectorAll('div[data-kind]')) {
      const shown = group.dataset.kind.split(' ').includes(kind) ||
        group.dataset.kind === 'managed' && ['business','property-manager','general-contractor'].includes(customer.value);
      group.hidden = !shown;
      group.querySelectorAll('input,select,textarea').forEach(field=>{field.disabled=!shown;});
    }
    const question = service.selectedOptions[0]?.dataset.question || '';
    const extra = form.querySelector('[data-extra]');
    extra.hidden = !question;
    extra.querySelector('span').textContent = question;
    extra.querySelector('input').disabled = !question;
  }
  function show(next,focus=true) {
    step=next;
    steps.forEach((part,index)=>part.hidden=index!==step);
    progress.forEach((dot,index)=>index===step?dot.setAttribute('aria-current','step'):dot.removeAttribute('aria-current'));
    if (focus) steps[step].querySelector('legend').focus();
  }
  form.querySelectorAll('[data-next]').forEach(button=>button.addEventListener('click',()=>{
    for (const input of steps[step].querySelectorAll('input,select,textarea')) if (!input.reportValidity()) return;
    questions();
    show(step+1);
  }));
  form.querySelectorAll('[data-back]').forEach(button=>button.addEventListener('click',()=>show(step-1)));
  service.addEventListener('change',questions);
  customer.addEventListener('change',questions);
  if (steps.length) {
    questions();
    show(0,false);
  }
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(steps.length && step!==steps.length-1) {steps[step].querySelector('[data-next]').click();return;}
    const submit = form.querySelector('[type=submit]');
    const values = new FormData(form);
    const photo = values.get('photo');
    values.delete('photo');
    const payload = {id,campaign,answers:{}};
    for (const [key,value] of values) {
      if(key.startsWith('answer_')) payload.answers[key.slice(7)]=value;
      else payload[key]=value;
    }
    submit.disabled=true;
    status.textContent='Sending your request…';
    try {
      if(photo?.size) {
        if(photo.size>2*1024*1024||!['image/jpeg','image/png','image/webp'].includes(photo.type)) throw new Error('Choose a JPEG, PNG or WebP image up to 2 MB.');
        payload.photo=await new Promise((resolve,reject)=>{
          const reader=new FileReader();
          reader.onload=()=>resolve(String(reader.result).split(',')[1]);
          reader.onerror=()=>reject(new Error('The photo could not be read.'));
          reader.readAsDataURL(photo);
        });
      }
      const response=await fetch('/sales-funnel/submit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      const result=await response.json();
      if(!response.ok||!result.reference) throw new Error(result.message||'Your request could not be sent. Please try again.');
      form.hidden=true;
      const progressList = document.querySelector('#progress');
      if (progressList) progressList.hidden=true;
      const confirmation=document.querySelector('#confirmation');
      confirmation.hidden=false;
      confirmation.querySelector('code').textContent=result.reference;
      confirmation.querySelector('h2').focus();
      status.textContent='';
    } catch(error) {
      status.textContent=error.message||'Your request could not be sent. Please try again.';
      submit.disabled=false;
    }
  });
}
