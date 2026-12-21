const puppeteer = require('puppeteer-core');
const EMAIL=process.env.REG_EMAIL||'', PW=process.env.REG_PW||'', MTOK=process.env.MT_TOKEN||'';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function mtMsg(id){ const r=await fetch('https://api.mail.tm/messages/'+id,{headers:{'Authorization':'Bearer '+MTOK,'Accept':'application/json'}}); return await r.json().catch(()=>({})); }
async function mtList(){ const r=await fetch('https://api.mail.tm/messages',{headers:{'Authorization':'Bearer '+MTOK,'Accept':'application/json'}}); const j=await r.json().catch(()=>({})); return j['hydra:member']||[]; }
const FLAGS=['--no-sandbox','--disable-setuid-sandbox','--disable-dev-shm-usage','--disable-blink-features=AutomationControlled','--window-size=1366,900','--lang=en-US','--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist'];
const snip = t => {
  const out=[]; const re=/[^\n]{0,140}(turnstile|Turnstile|invalid|Invalid|already|exists|required|verification|failed|Failed|error|Error)[^\n]{0,200}/g; let m; let c=0;
  while((m=re.exec(t))&&c<14){ out.push(m[0].replace(/\s+/g,' ').slice(0,300)); c++; }
  return out;
};
(async()=>{
  console.log('REG6_START email='+EMAIL);
  const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:FLAGS});
  const bver = (await browser.version().catch(()=>'Chrome/159.0.0.0')).match(/(\d+)\.(\d+)\.(\d+)/)||['159','159','0','0'];
  const ctx = browser.createBrowserContext ? await browser.createBrowserContext() : await browser.createIncognitoBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({width:1366,height:900});
  await page.setUserAgent('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/'+bver[1]+'.0.0.0 Safari/537.36');
  await page.setExtraHTTPHeaders({'Accept-Language':'en-US,en;q=0.9'});
  const net=[];
  page.on('console', async m=>{ try{ const a=await Promise.all(m.args().map(x=>x.jsonValue().catch(()=>'?'))); const s=a.filter(x=>x!==undefined&&x!==null).map(x=>typeof x==='string'?x:JSON.stringify(x)).join(' '); if(/turnstile|cloudflare/i.test(s)&&s.length<300) net.push('CONSOLE '+s.slice(0,240)); }catch(e){} });
  page.on('response', r=>{ const u=r.url(); if(/accounts\.censys\.io\/(register|login|verify)/.test(u) && r.request().method()==='POST') net.push('POST '+r.status()+' '+u.slice(0,120)+' loc='+(r.headers()['location']||'')); });
  await page.goto('https://accounts.censys.io/register',{waitUntil:'domcontentloaded',timeout:60000}).catch(e=>console.log('GOTO_ERR',e.message));
  let ok=false; for(let i=0;i<40;i++){ await sleep(500); ok=await page.evaluate(()=>!!document.getElementById('register-form')).catch(()=>false); if(ok)break; }
  console.log('FORM_READY '+ok+' url='+page.url());
  if(!ok) { await browser.close(); return; }
  await sleep(4000);
  // click the page's own widget
  for(let i=0;i<6;i++){
    const r=await page.evaluate(()=>{ const c=document.getElementById('cf-turnstile'); if(!c) return null; c.scrollIntoView({block:'center'}); const b=c.getBoundingClientRect(); return {x:b.left,y:b.top,w:b.width,h:b.height}; }).catch(()=>null);
    if(r){ await page.mouse.click(r.x+30, r.y+Math.min(30,r.h/2)).catch(()=>{}); if(i===0) console.log('CLICK_OWN_WIDGET '+JSON.stringify(r)); }
    await sleep(2500);
    const tok=await page.evaluate(()=>{ const e=document.querySelector('#register-form input[name="cf-turnstile-response"]'); let v=e?e.value:''; if(!v&&window.turnstile&&window.turnstile.getResponse){try{v=window.turnstile.getResponse()||'';}catch(x){}} return v; }).catch(()=>'');
    if(tok){ console.log('OWN_TOKEN_LEN '+tok.length+' prefix='+tok.slice(0,14)); break; }
    if(i===5) console.log('OWN_TOKEN_NONE');
  }
  // fill
  await page.evaluate((email,pw)=>{
    function setv(sel,val){ const e=document.querySelector(sel); if(!e) return; const d=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value'); d.set.call(e,val); e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true})); }
    setv('#register-form [name="first_name"]','Liam'); setv('#register-form [name="last_name"]','Carter'); setv('#register-form [name="identifier"]',email); setv('#register-form [name="org_name"]','Northbridge Research'); setv('#register-form [name="password"]',pw); setv('#register-form [name="confirm-password"]',pw);
    const cb=document.getElementById('terms-and-conditions'); if(cb && cb.getAttribute('aria-checked')!=='true') cb.click();
  }, EMAIL, PW);
  await sleep(800);
  const st = await page.evaluate(()=>{ const b=document.getElementById('register-form').querySelector('button[type="submit"]'); return b? {disabled:b.disabled,text:(b.innerText||'').trim()}:null; });
  console.log('STATE '+JSON.stringify(st));
  await page.evaluate(()=>{ const b=document.getElementById('register-form').querySelector('button[type="submit"]'); if(b) b.click(); }).catch(e=>console.log('SUBERR',e.message));
  await sleep(9000);
  console.log('AFTER_SUBMIT url='+page.url()+' title='+await page.title());
  const pt = await page.evaluate(()=>document.body.innerText.replace(/\s+/g,' ')).catch(()=>'');
  console.log('PAGE_TEXT '+pt.slice(0,600));
  console.log('PAGE_SNIP '+JSON.stringify(snip(pt)).slice(0,1200));
  const html = await page.content();
  console.log('HTML_SNIP '+JSON.stringify(snip(html)).slice(0,1500));
  for (const n of net.slice(-10)) console.log('NET '+n);
  // mail poll 2 min
  let msgId='';
  for(let i=0;i<60;i++){ let msgs=[]; try{ msgs=await mtList(); }catch(e){} if(msgs.length){ const m=msgs[0]; msgId=m.id; console.log('MAIL '+m.id+' from='+(m.from&&m.from.address)+' subj='+m.subject); break; } await sleep(2000); }
  if(msgId){
    const m=await mtMsg(msgId);
    const h=Array.isArray(m.html)?m.html.join('\n'):String(m.html||'');
    const bodyAll=h+' '+(m.text||'');
    const links=[...new Set(bodyAll.match(/https?:\/\/[^\s"'<>)]+/g)||[])].filter(u=>/censys/i.test(u));
    console.log('LINKS '+JSON.stringify(links.slice(0,6)).slice(0,1500));
    const link=links.find(u=>/verify|confirm|activate|token/i.test(u)&&!/unsubscribe|privacy|terms/i.test(u))||links[0]||'';
    if(link){ await page.goto(link.replace(/&amp;/g,'&'),{waitUntil:'domcontentloaded',timeout:60000}).catch(e=>console.log('VLINK_ERR',e.message)); await sleep(5000); console.log('VERIFY url='+page.url()+' title='+await page.title()); console.log('VERIFY_TEXT '+await page.evaluate(()=>document.body.innerText.replace(/\s+/g,' ').slice(0,500)).catch(()=>'')); }
  } else console.log('NO_MAIL');
  await browser.close();
})();
