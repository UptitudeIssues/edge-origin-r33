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
  console.log('REG2_START email='+EMAIL);
  const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-setuid-sandbox','--disable-dev-shm-usage','--disable-blink-features=AutomationControlled','--window-size=1366,900','--lang=en-US','--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist']});
  const bver = (await browser.version().catch(()=>'Chrome/159.0.0.0')).match(/(\d+)\.(\d+)\.(\d+)/)||['159','159','0','0'];
  console.log('BROWSER '+await browser.version());
  const page = await browser.newPage();
  await page.setViewport({width:1366,height:900});
  const ua='Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/'+bver[1]+'.0.0.0 Safari/537.36';
  await page.setUserAgent(ua,{brands:[{brand:'Google Chrome',version:bver[1]},{brand:'Chromium',version:bver[1]},{brand:'Not?A_Brand',version:'24'}],fullVersionList:[{brand:'Google Chrome',version:bver[1]+'.'+bver[2]+'.'+bver[3]+'.0'},{brand:'Chromium',version:bver[1]+'.'+bver[2]+'.'+bver[3]+'.0'},{brand:'Not?A_Brand',version:'24.0.0.0'}]});
  await page.setExtraHTTPHeaders({'Accept-Language':'en-US,en;q=0.9'});
  const xhr=[];
  page.on('response', async r=>{
    const u=r.url();
    if (/accounts\.censys\.io\/(register|login|verify)/.test(u) && r.request().method()==='POST') {
      let t=''; try{ t=(await r.text()).slice(0,3000);}catch(e){}
      xhr.push({u:u.slice(0,180), s:r.status(), loc:r.headers()['location']||'', t:t.replace(/\s+/g,' ').slice(0,1500)});
    }
  });
  await page.goto('https://accounts.censys.io/register',{waitUntil:'domcontentloaded',timeout:60000}).catch(e=>console.log('GOTO_ERR',e.message));
  let ok=false; for(let i=0;i<40;i++){ await sleep(500); ok=await page.evaluate(()=>!!document.getElementById('register-form')).catch(()=>false); if(ok)break; }
  console.log('FORM_READY '+ok+' url='+page.url());
  if(!ok){ console.log('PAGE '+await page.evaluate(()=>document.title+' | '+document.body.innerText.slice(0,300)).catch(()=>'')); await browser.close(); return; }
  let tok='';
  for(let i=0;i<55;i++){ tok=await getTok(page); if(tok) break; await sleep(700); }
  if(!tok){ console.log('RELOAD_RETRY'); await page.reload({waitUntil:'domcontentloaded',timeout:60000}).catch(e=>console.log('RELOAD_ERR',e.message)); await sleep(3000); for(let i=0;i<55;i++){ tok=await getTok(page); if(tok) break; await sleep(700); } }
  console.log('TS_TOKEN_LEN '+tok.length+' prefix='+tok.slice(0,14));
  const fillRes = await page.evaluate((email,pw)=>{
    function setv(sel,val){ const e=document.querySelector(sel); if(!e) return 'no '+sel; const d=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value'); d.set.call(e,val); e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true})); return sel+'='+e.value.length; }
    return [setv('[name="first_name"]','Liam'),setv('[name="last_name"]','Carter'),setv('[name="identifier"]',email),setv('[name="org_name"]','Northbridge Research'),setv('[name="password"]',pw),setv('[name="confirm-password"]',pw)];
  }, EMAIL, PW).catch(e=>['ERR '+e.message]);
  console.log('FILL '+JSON.stringify(fillRes));
  await page.evaluate(()=>{ const cb=document.getElementById('terms-and-conditions'); if(cb && cb.getAttribute('aria-checked')!=='true') cb.click(); }).catch(()=>{});
  await sleep(600);
  const st = await page.evaluate(()=>{ const b=document.querySelector('button[type="submit"]'); const cb=document.getElementById('terms-and-conditions'); return {cb:cb?cb.getAttribute('aria-checked'):null, disabled:b?b.disabled:null, text:b?(b.innerText||'').trim():null}; });
  console.log('STATE '+JSON.stringify(st));
  await page.evaluate(()=>{ const b=document.querySelector('button[type="submit"]'); if(b && !b.disabled) b.click(); else if(b) b.click(); }).catch(e=>console.log('SUBERR',e.message));
  await sleep(9000);
  console.log('AFTER_SUBMIT url='+page.url()+' title='+await page.title());
  console.log('PAGE_TEXT '+await page.evaluate(()=>document.body.innerText.replace(/\s+/g,' ').slice(0,800)).catch(()=>''));
  for (const x of xhr) console.log('XHR_POST '+x.s+' '+x.u+' loc='+x.loc+' :: '+x.t.slice(0,1200));
  // poll mail
  let msgId='';
  for(let i=0;i<45;i++){ let msgs=[]; try{ msgs=await mtList(); }catch(e){ console.log('MT_ERR '+e.message); } if(msgs.length){ const m=msgs[0]; msgId=m.id; console.log('MAIL '+m.id+' from='+(m.from&&m.from.address)+' subj='+m.subject); break; } await sleep(2000); }
  if(msgId){
    const m=await mtMsg(msgId);
    const h=Array.isArray(m.html)?m.html.join('\n'):String(m.html||'');
    const bodyAll=h+' '+(m.text||'');
    const links=[...new Set(bodyAll.match(/https?:\/\/[^\s"'<>)]+/g)||[])].filter(u=>/censys/i.test(u));
    console.log('LINKS '+JSON.stringify(links.slice(0,6)).slice(0,1500));
    const link=links.find(u=>/verify|confirm|activate|token/i.test(u)&&!/unsubscribe|privacy|terms/i.test(u))||links[0]||'';
    if(link){
      await page.goto(link.replace(/&amp;/g,'&'),{waitUntil:'domcontentloaded',timeout:60000}).catch(e=>console.log('VLINK_ERR',e.message));
      await sleep(5000);
      console.log('VERIFY url='+page.url()+' title='+await page.title());
      console.log('VERIFY_TEXT '+await page.evaluate(()=>document.body.innerText.replace(/\s+/g,' ').slice(0,500)).catch(()=>''));
    }
  } else console.log('NO_MAIL');
  await browser.close();
})();
