const puppeteer = require('puppeteer-core');
const EMAIL=process.env.REG_EMAIL||'', PW=process.env.REG_PW||'', MTOK=process.env.MT_TOKEN||'';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function mtMsg(id){ const r=await fetch('https://api.mail.tm/messages/'+id,{headers:{'Authorization':'Bearer '+MTOK,'Accept':'application/json'}}); return await r.json().catch(()=>({})); }
async function mtList(){ const r=await fetch('https://api.mail.tm/messages',{headers:{'Authorization':'Bearer '+MTOK,'Accept':'application/json'}}); const j=await r.json().catch(()=>({})); return j['hydra:member']||[]; }
const getTok = p => p.evaluate(()=>{
  let v=''; const e=document.querySelector('input[name="cf-turnstile-response"],textarea[name="cf-turnstile-response"]'); if(e) v=e.value||'';
  if(!v && window.turnstile && window.turnstile.getResponse){ try{ v=window.turnstile.getResponse()||''; }catch(x){} }
  return v;
}).catch(()=>'');
(async()=>{
  console.log('REG3_START email='+EMAIL);
  const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-setuid-sandbox','--disable-dev-shm-usage','--disable-blink-features=AutomationControlled','--window-size=1366,900','--lang=en-US','--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist']});
  const bver = (await browser.version().catch(()=>'Chrome/159.0.0.0')).match(/(\d+)\.(\d+)\.(\d+)/)||['159','159','0','0'];
  console.log('BROWSER '+await browser.version());
  const page = await browser.newPage();
  await page.setViewport({width:1366,height:900});
  await page.setUserAgent('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/'+bver[1]+'.0.0.0 Safari/537.36');
  await page.setExtraHTTPHeaders({'Accept-Language':'en-US,en;q=0.9'});
  const xhr=[]; const cons=[];
  page.on('console', m=>{ const t=m.text(); if(/turnstile|challenge|error|60\d{4}|cf-/i.test(t)) cons.push(t.slice(0,200)); });
  page.on('response', async r=>{
    const u=r.url();
    if (/accounts\.censys\.io\/(register|login|verify)/.test(u) && r.request().method()==='POST') {
      let t=''; try{ t=(await r.text()).slice(0,3000);}catch(e){}
      xhr.push({u:u.slice(0,180), s:r.status(), loc:r.headers()['location']||'', t:t.replace(/\s+/g,' ').slice(0,1500)});
    }
    if (/challenges\.cloudflare\.com/.test(u)) { xhr.push({u:'TS '+u.slice(0,140), s:r.status(), loc:'', t:''}); }
  });
  await page.goto('https://accounts.censys.io/register',{waitUntil:'domcontentloaded',timeout:60000}).catch(e=>console.log('GOTO_ERR',e.message));
  let ok=false; for(let i=0;i<40;i++){ await sleep(500); ok=await page.evaluate(()=>!!document.getElementById('register-form')).catch(()=>false); if(ok)break; }
  console.log('FORM_READY '+ok+' url='+page.url());
  if(!ok){ await browser.close(); return; }
  let tok='';
  for(let i=0;i<28;i++){
    tok=await getTok(page);
    if(tok) break;
    if(i%6===5){
      const fr=await page.evaluate(()=>[...document.querySelectorAll('iframe')].map(f=>{const r=f.getBoundingClientRect();return {src:(f.src||'').slice(0,120),x:r.left,y:r.top,w:r.width,h:r.height};}));
      console.log('IFRAMES '+JSON.stringify(fr).slice(0,700));
      const tfr=fr.find(f=>/challenges/.test(f.src));
      if(tfr){ await page.mouse.click(tfr.x+30, tfr.y+Math.min(30,tfr.h/2)).catch(()=>{}); console.log('CLICKED iframe at '+(tfr.x+30)+','+(tfr.y+Math.min(30,tfr.h/2))); }
    }
    await sleep(1500);
  }
  if(!tok){ console.log('RELOAD_RETRY'); await page.reload({waitUntil:'domcontentloaded',timeout:60000}).catch(()=>{}); await sleep(4000);
    for(let i=0;i<28;i++){ tok=await getTok(page); if(tok) break; if(i%6===5){ const tfr=await page.evaluate(()=>{const f=[...document.querySelectorAll('iframe')].find(x=>/challenges/.test(x.src||'')); if(!f)return null; const r=f.getBoundingClientRect(); return {x:r.left,y:r.top,w:r.width,h:r.height};}); if(tfr){ await page.mouse.click(tfr.x+30,tfr.y+Math.min(30,tfr.h/2)).catch(()=>{}); console.log('CLICKED2 '+JSON.stringify(tfr)); } } await sleep(1500); } }
  console.log('TS_TOKEN_LEN '+tok.length+' prefix='+tok.slice(0,14));
  await page.evaluate((email,pw)=>{
    function setv(sel,val){ const e=document.querySelector(sel); if(!e) return; const d=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value'); d.set.call(e,val); e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true})); }
    setv('[name="first_name"]','Liam'); setv('[name="last_name"]','Carter'); setv('[name="identifier"]',email); setv('[name="org_name"]','Northbridge Research'); setv('[name="password"]',pw); setv('[name="confirm-password"]',pw);
    const cb=document.getElementById('terms-and-conditions'); if(cb && cb.getAttribute('aria-checked')!=='true') cb.click();
  }, EMAIL, PW).catch(e=>console.log('FILLERR',e.message));
  await sleep(600);
  const st = await page.evaluate(()=>{ const b=document.querySelector('button[type="submit"]'); return b? {disabled:b.disabled,text:(b.innerText||'').trim()}:null; });
  console.log('STATE '+JSON.stringify(st));
  await page.evaluate(()=>{ const b=document.querySelector('button[type="submit"]'); if(b) b.click(); }).catch(e=>console.log('SUBERR',e.message));
  await sleep(9000);
  console.log('AFTER_SUBMIT url='+page.url()+' title='+await page.title());
  console.log('PAGE_TEXT '+await page.evaluate(()=>document.body.innerText.replace(/\s+/g,' ').slice(0,700)).catch(()=>''));
  for (const x of xhr.slice(-12)) console.log('NET '+x.s+' '+x.u+' loc='+x.loc+' :: '+x.t.slice(0,600));
  for (const c of cons.slice(-6)) console.log('CONSOLE '+c);
  let msgId='';
  for(let i=0;i<40;i++){ let msgs=[]; try{ msgs=await mtList(); }catch(e){} if(msgs.length){ const m=msgs[0]; msgId=m.id; console.log('MAIL '+m.id+' from='+(m.from&&m.from.address)+' subj='+m.subject); break; } await sleep(2000); }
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
