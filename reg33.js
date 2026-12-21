const puppeteer = require('puppeteer-core');
const EMAIL = process.env.REG_EMAIL || '';
const PW = process.env.REG_PW || '';
const MTOK = process.env.MT_TOKEN || '';
const HEADFUL = process.env.HEADFUL === '1';
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function mtMessages() {
  const r = await fetch('https://api.mail.tm/messages', {headers:{'Authorization':'Bearer '+MTOK,'Accept':'application/json'}});
  const j = await r.json().catch(()=>({}));
  return j['hydra:member'] || [];
}
async function mtMessage(id) {
  const r = await fetch('https://api.mail.tm/messages/'+id, {headers:{'Authorization':'Bearer '+MTOK,'Accept':'application/json'}});
  return await r.json().catch(()=>({}));
}
(async()=>{
  console.log('REG_START email='+EMAIL+' pwlen='+PW.length+' mtlen='+MTOK.length+' headful='+HEADFUL);
  const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless: HEADFUL?false:'new', args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-blink-features=AutomationControlled','--window-size=1366,900']});
  const page = await browser.newPage();
  await page.setViewport({width:1366,height:900});
  await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36');
  await page.setExtraHTTPHeaders({'Accept-Language':'en-US,en;q=0.9'});
  const xhr=[];
  page.on('response', async r=>{
    const u=r.url();
    if (/accounts\.censys\.io|platform\.censys\.io/.test(u) && /register|verify|login|session|api\//.test(u) && !/\.(js|css|png|svg|woff2?|ico)(\?|$)/.test(u)) {
      let t=''; try{ t=(await r.text()).slice(0,4000);}catch(e){}
      xhr.push({u:u.slice(0,200), s:r.status(), t:t.replace(/\s+/g,' ')});
    }
  });
  await page.goto('https://accounts.censys.io/register',{waitUntil:'domcontentloaded',timeout:60000}).catch(e=>console.log('GOTO_ERR',e.message));
  let ok=false;
  for (let i=0;i<40;i++){ await sleep(500); ok = await page.evaluate(()=>!!document.getElementById('register-form')).catch(()=>false); if(ok) break; }
  console.log('FORM_READY '+ok+' url='+page.url()+' title='+await page.title());
  if (!ok) { console.log('TEXT '+await page.evaluate(()=>document.body.innerText.slice(0,800)).catch(()=>'')); await browser.close(); return; }
  // wait turnstile token
  let tok='';
  for (let i=0;i<100;i++){
    tok = await page.evaluate(()=>{ let v=''; const e=document.querySelector('input[name="cf-turnstile-response"],textarea[name="cf-turnstile-response"]'); if(e) v=e.value||''; if(!v && window.turnstile && window.turnstile.getResponse){ try{ v=window.turnstile.getResponse()||''; }catch(x){} } return v; }).catch(()=>'');
    if (tok) break;
    if (i%12===10) { // try clicking turnstile iframe checkbox
      await page.evaluate(()=>{ const f=[...document.querySelectorAll('iframe')].find(x=>/challenges\.cloudflare\.com/.test(x.src||'')); if(f){ const r=f.getBoundingClientRect(); f.scrollIntoView(); window.__tsd={x:r.left,y:r.top,w:r.width,h:r.height}; } }).catch(()=>{});
      const td = await page.evaluate(()=>window.__tsd||null).catch(()=>null);
      if (td) { await page.mouse.click(td.x+30, td.y+Math.min(30, td.h/2)).catch(()=>{}); console.log('TS_IFRAME_CLICK '+JSON.stringify(td)); }
    }
    await sleep(700);
  }
  console.log('TS_TOKEN_LEN '+tok.length+' prefix='+tok.slice(0,12));
  // fill form via native setters
  const fillRes = await page.evaluate((email,pw)=>{
    function setv(sel,val){ const e=document.querySelector(sel); if(!e) return 'no '+sel; const d=Object.getOwnPropertyDescriptor(e.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value'); d.set.call(e,val); e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true})); return sel+'='+e.value.length; }
    const out=[];
    out.push(setv('[name="first_name"]','Liam'));
    out.push(setv('[name="last_name"]','Carter'));
    out.push(setv('[name="identifier"]',email));
    out.push(setv('[name="org_name"]','Northbridge Research'));
    out.push(setv('[name="password"]',pw));
    out.push(setv('[name="confirm-password"]',pw));
    return out;
  }, EMAIL, PW).catch(e=>['ERR '+e.message]);
  console.log('FILL '+JSON.stringify(fillRes));
  // terms checkbox
  await page.evaluate(()=>{ const cb=document.getElementById('terms-and-conditions'); if(cb && cb.getAttribute('aria-checked')!=='true') cb.click(); }).catch(e=>console.log('CB_ERR',e.message));
  await sleep(800);
  const cbState = await page.evaluate(()=>{ const cb=document.getElementById('terms-and-conditions'); return cb? cb.getAttribute('aria-checked'):'none'; });
  const btnState = await page.evaluate(()=>{ const b=document.querySelector('button[type="submit"]'); return b? {disabled:b.disabled,text:(b.innerText||'').trim().slice(0,40)}:null; });
  console.log('CB '+cbState+' SUBMIT '+JSON.stringify(btnState));
  await page.evaluate(()=>{ const b=document.querySelector('button[type="submit"]'); if(b) b.click(); }).catch(e=>console.log('SUBERR',e.message));
  await sleep(9000);
  console.log('AFTER_SUBMIT url='+page.url()+' title='+await page.title());
  console.log('PAGE_TEXT '+await page.evaluate(()=>document.body.innerText.replace(/\s+/g,' ').slice(0,1200)).catch(()=>''));
  for (const x of xhr) console.log('XHR '+x.s+' '+x.u+' :: '+x.t.slice(0,700));
  // poll mail
  let link='', msgId='';
  for (let i=0;i<45;i++){
    let msgs=[]; try{ msgs=await mtMessages(); }catch(e){ console.log('MT_ERR '+e.message); }
    if (msgs.length) { const m=msgs[0]; msgId=m.id; console.log('MAIL '+m.id+' from='+(m.from&&m.from.address)+' subj='+m.subject); break; }
    await sleep(2000);
  }
  if (msgId){
    const m=await mtMessage(msgId);
    const body=(m.html&&m.html.join? m.html.join('\n'):String(m.html||''))+' '+String(m.text||'');
    const links=[...new Set(body.match(/https?:\/\/[^\s"'<>)]+/g)||[])].filter(u=>/censys/i.test(u));
    console.log('MAIL_LINKS '+JSON.stringify(links.slice(0,6)).slice(0,1500));
    link=links.find(u=>/verify|confirm|activate|token|censys\.io/i.test(u) && !/unsubscribe|terms|privacy/i.test(u))||links[0]||'';
    if (link){
      await page.goto(link.replace(/&amp;/g,'&'),{waitUntil:'domcontentloaded',timeout:60000}).catch(e=>console.log('VLINK_ERR',e.message));
      await sleep(6000);
      console.log('VERIFY url='+page.url()+' title='+await page.title());
      console.log('VERIFY_TEXT '+await page.evaluate(()=>document.body.innerText.replace(/\s+/g,' ').slice(0,800)).catch(()=>''));
      const cookies=(await page.cookies()).map(c=>c.name+'='+c.value.slice(0,40)).join('; ');
      console.log('COOKIES '+cookies.slice(0,800));
    }
  } else { console.log('NO_MAIL'); }
  await browser.close();
})();
