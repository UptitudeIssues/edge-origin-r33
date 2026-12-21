const puppeteer = require('puppeteer-core');
const EMAIL=process.env.REG_EMAIL||'', PW=process.env.REG_PW||'', MTOK=process.env.MT_TOKEN||'';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function mtMsg(id){ const r=await fetch('https://api.mail.tm/messages/'+id,{headers:{'Authorization':'Bearer '+MTOK,'Accept':'application/json'}}); return await r.json().catch(()=>({})); }
async function mtList(){ const r=await fetch('https://api.mail.tm/messages',{headers:{'Authorization':'Bearer '+MTOK,'Accept':'application/json'}}); const j=await r.json().catch(()=>({})); return j['hydra:member']||[]; }
(async()=>{
  console.log('REG4_START email='+EMAIL);
  const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-setuid-sandbox','--disable-dev-shm-usage','--disable-blink-features=AutomationControlled','--window-size=1366,900','--lang=en-US','--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist']});
  const bver = (await browser.version().catch(()=>'Chrome/159.0.0.0')).match(/(\d+)\.(\d+)\.(\d+)/)||['159','159','0','0'];
  const ctx = browser.createBrowserContext ? await browser.createBrowserContext() : await browser.createIncognitoBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({width:1366,height:900});
  await page.setUserAgent('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/'+bver[1]+'.0.0.0 Safari/537.36');
  await page.setExtraHTTPHeaders({'Accept-Language':'en-US,en;q=0.9'});
  const cons=[];
  page.on('console', async m=>{ try{ const a=await Promise.all(m.args().map(x=>x.jsonValue().catch(()=>'?'))); const s=a.map(x=>typeof x==='string'?x:JSON.stringify(x)).join(' '); if(s&&s.length<300) cons.push(s.slice(0,260)); }catch(e){} });
  await page.goto('https://accounts.censys.io/register',{waitUntil:'domcontentloaded',timeout:60000}).catch(e=>console.log('GOTO_ERR',e.message));
  let ok=false; for(let i=0;i<40;i++){ await sleep(500); ok=await page.evaluate(()=>!!document.getElementById('register-form')).catch(()=>false); if(ok)break; }
  console.log('FORM_READY '+ok+' url='+page.url());
  if(!ok) { await browser.close(); return; }
  await sleep(1500);
  const pre = await page.evaluate(()=>{
    const c=document.getElementById('cf-turnstile');
    return {hasTurnstile: !!window.turnstile, renderType: window.turnstile? typeof window.turnstile.render:'none', container: c? c.outerHTML.slice(0,400):null, iframes: document.querySelectorAll('iframe').length, inputs:[...document.querySelectorAll('input')].map(i=>i.name||i.id).slice(0,20)};
  });
  console.log('PRE '+JSON.stringify(pre).slice(0,900));
  // render our own widget
  const r = await page.evaluate(()=>{
    try {
      window.__tt=''; window.__tterr='';
      let el=document.getElementById('myts'); if(!el){ el=document.createElement('div'); el.id='myts'; document.body.prepend(el); }
      const wid = window.turnstile.render(el, {sitekey:'0x4AAAAAABjg6n-QhgoAZ7G9', callback: t=>{ window.__tt=t; }, 'error-callback': e=>{ window.__tterr=String(e); }, 'expired-callback': ()=>{}, 'timeout-callback': ()=>{ window.__tterr='timeout'; }});
      window.__wid=wid;
      return 'rendered wid='+wid;
    } catch(e){ return 'ERR '+e.message; }
  }).catch(e=>'EVALERR '+e.message);
  console.log('RENDER '+r);
  let tok='';
  for(let i=0;i<30;i++){ tok=await page.evaluate(()=>window.__tt||'').catch(()=>''); if(tok) break; await sleep(1000); }
  const tterr = await page.evaluate(()=>window.__tsterr||window.__tsterr||window.__tsterr||'').catch(()=>'');
  const tterr2 = await page.evaluate(()=>String(window.__tsterr||'')).catch(()=>'');
  const terr = await page.evaluate(()=>window.__tsterr||window.__tsterr||'').catch(()=>'');
  const e2 = await page.evaluate(()=>window.__tsterr||'').catch(()=>'');
  const terr3 = await page.evaluate(()=>window.__tsterr||window.__tsterr||'').catch(()=>'');
  const state = await page.evaluate(()=>({tt:(window.__tt||''), err:(window.__tsterr||''), iframes:[...document.querySelectorAll('iframe')].map(f=>({src:(f.src||'').slice(0,100),w:f.getBoundingClientRect().width})), myts: document.getElementById('myts')?document.getElementById('myts').outerHTML.slice(0,300):null}));
  console.log('TS_STATE '+JSON.stringify(state).slice(0,900));
  tok = state.tt||'';
  console.log('TOK_LEN '+tok.length+' prefix='+tok.slice(0,14));
  for (const c of cons.slice(-8)) console.log('CONSOLE '+c);
  if(!tok){ await browser.close(); return; }
  // fill + POST via page fetch (same-origin, has Fastly cookies)
  const info = await page.evaluate(()=>{ const f=document.getElementById('register-form'); const g=n=>{const e=f.querySelector('[name="'+n+'"]'); return e?e.value:'';}; return {action:f.getAttribute('action'), flow:g('flow'), csrf:g('csrf_token'), provider:g('provider'), inv:g('invitationToken')}; });
  console.log('FORM action='+info.action+' flow='+info.flow+' csrf_len='+info.csrf.length);
  const res = await page.evaluate(async (info,email,pw,tok)=>{
    const body=new URLSearchParams({first_name:'Liam',last_name:'Carter',identifier:email,org_name:'Northbridge Research',password:pw,'confirm-password':pw,terms_and_conditions:'true',flow:info.flow,csrf_token:info.csrf,provider:info.provider||'',invitationToken:info.inv||'','cf-turnstile-response':tok});
    const r=await fetch(info.action,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded','Accept':'text/html,application/xhtml+xml'},body:body.toString(),redirect:'follow'});
    const t=await r.text();
    return {status:r.status, url:r.url, len:t.length, text:t.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').slice(0,900)};
  }, info, EMAIL, PW, tok).catch(e=>({err:e.message}));
  console.log('POST_RES '+JSON.stringify(res).slice(0,1400));
  let msgId='';
  for(let i=0;i<40;i++){ let msgs=[]; try{ msgs=await mtList(); }catch(e){} if(msgs.length){ const m=msgs[0]; msgId=m.id; console.log('MAIL '+m.id+' from='+(m.from&&m.from.address)+' subj='+m.subject); break; } await sleep(2000); }
  if(msgId){
    const m=await mtMsg(msgId);
    const h=Array.isArray(m.html)?m.html.join('\n'):String(m.html||'');
    const bodyAll=h+' '+(m.text||'');
    const links=[...new Set(bodyAll.match(/https?:\/\/[^\s"'<>)]+/g)||[])].filter(u=>/censys/i.test(u));
    console.log('LINKS '+JSON.stringify(links.slice(0,6)).slice(0,1500));
    const link=links.find(u=>/verify|confirm|activate|token/i.test(u)&&!/unsubscribe|privacy|terms/i.test(u))||links[0]||'';
    if(link){ const p2=await ctx.newPage(); await p2.setUserAgent('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/'+bver[1]+'.0.0.0 Safari/537.36'); await p2.goto(link.replace(/&amp;/g,'&'),{waitUntil:'domcontentloaded',timeout:60000}).catch(e=>console.log('VLINK_ERR',e.message)); await sleep(5000); console.log('VERIFY url='+p2.url()+' title='+await p2.title()); console.log('VERIFY_TEXT '+await p2.evaluate(()=>document.body.innerText.replace(/\s+/g,' ').slice(0,500)).catch(()=>'')); }
  } else console.log('NO_MAIL');
  await browser.close();
})();
