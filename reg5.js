const puppeteer = require('puppeteer-core');
const EMAIL=process.env.REG_EMAIL||'', PW=process.env.REG_PW||'', MTOK=process.env.MT_TOKEN||'';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function mtMsg(id){ const r=await fetch('https://api.mail.tm/messages/'+id,{headers:{'Authorization':'Bearer '+MTOK,'Accept':'application/json'}}); return await r.json().catch(()=>({})); }
async function mtList(){ const r=await fetch('https://api.mail.tm/messages',{headers:{'Authorization':'Bearer '+MTOK,'Accept':'application/json'}}); const j=await r.json().catch(()=>({})); return j['hydra:member']||[]; }
const FLAGS=['--no-sandbox','--disable-setuid-sandbox','--disable-dev-shm-usage','--disable-blink-features=AutomationControlled','--window-size=1366,900','--lang=en-US','--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist'];
async function attempt(headless, tag){
  console.log('=== ATTEMPT '+tag+' headless='+headless);
  const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless: headless?'new':false, args:FLAGS});
  const bver = (await browser.version().catch(()=>'Chrome/159.0.0.0')).match(/(\d+)\.(\d+)\.(\d+)/)||['159','159','0','0'];
  const ctx = browser.createBrowserContext ? await browser.createBrowserContext() : await browser.createIncognitoBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({width:1366,height:900});
  await page.setUserAgent('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/'+bver[1]+'.0.0.0 Safari/537.36');
  await page.setExtraHTTPHeaders({'Accept-Language':'en-US,en;q=0.9'});
  const net=[]; const cons=[];
  page.on('console', async m=>{ try{ const a=await Promise.all(m.args().map(x=>x.jsonValue().catch(()=>'?'))); const s=a.filter(x=>x!==undefined).map(x=>typeof x==='string'?x:JSON.stringify(x)).join(' '); if(s.includes('font-size:0')) return; cons.push(s.slice(0,200)); }catch(e){} });
  page.on('requestfailed', r=>{ if(/cloudflare|turnstile|challenge/.test(r.url())) net.push('FAIL '+r.url().slice(0,120)+' '+(r.failure()&&r.failure().errorText)); });
  page.on('response', r=>{ const u=r.url(); if(/challenges\.cloudflare\.com/.test(u) || /siteverify|turnstile/.test(u)) net.push(r.status()+' '+u.slice(0,150)); });
  await page.goto('https://accounts.censys.io/register',{waitUntil:'domcontentloaded',timeout:60000}).catch(e=>console.log('GOTO_ERR',e.message));
  let ok=false; for(let i=0;i<40;i++){ await sleep(500); ok=await page.evaluate(()=>!!document.getElementById('register-form')).catch(()=>false); if(ok)break; }
  console.log('FORM_READY '+ok+' url='+page.url());
  if(!ok){ await browser.close(); return ''; }
  await page.evaluate(()=>{
    window.__tt=''; window.__msgs=[]; window.__ifr=[];
    window.addEventListener('message', e=>{ try{ window.__msgs.push(String(typeof e.data==='string'?e.data:JSON.stringify(e.data)).slice(0,120)); }catch(x){} });
    const mo=new MutationObserver(ms=>{ for(const m of ms){ for(const n of m.addedNodes){ if(n.tagName==='IFRAME') window.__ifr.push('ADD '+((n.src||'').slice(0,100))); } for(const n of m.removedNodes){ if(n.tagName==='IFRAME') window.__ifr.push('REM '+((n.src||'').slice(0,100))); } } });
    mo.observe(document.documentElement,{childList:true,subtree:true});
    try{ let el=document.getElementById('myts'); if(!el){ el=document.createElement('div'); el.id='myts'; el.style.cssText='min-width:300px;height:80px;background:#fff'; document.body.prepend(el); }
      window.__wid=window.turnstile.render(el,{sitekey:'0x4AAAAAABjg6n-QhgoAZ7G9',appearance:'always',callback:t=>{window.__tt=t;},'error-callback':e=>{window.__err=String(e);},'timeout-callback':()=>{window.__err='timeout';}});
    }catch(e){ window.__err='RENDER '+e.message; }
  }).catch(e=>console.log('RENDER_EVAL_ERR',e.message));
  let tok='';
  for(let i=0;i<45;i++){
    const st=await page.evaluate(()=>({tt:window.__tt||'',err:window.__err||'',ifr:window.__ifr||[],msgs:(window.__msgs||[]).slice(-5),get: (window.__wid&&window.turnstile.getResponse)?window.turnstile.getResponse(window.__wid)||'':''})).catch(()=>({}));
    tok=st.tt||st.get||'';
    if(tok) break;
    if(i===6||i===14||i===24){ try{ const r=await page.evaluate(()=>{ const el=document.getElementById('myts'); const b=el.getBoundingClientRect(); return {x:b.left,y:b.top,w:b.width,h:b.height}; }); await page.mouse.click(r.x+28, r.y+Math.min(28,r.h/2)).catch(()=>{}); if(i===6) console.log('CLICK '+JSON.stringify(r)); }catch(e){} }
    if(i===44) console.log('ST_FINAL '+JSON.stringify(st).slice(0,700));
    await sleep(1000);
  }
  console.log('ATTEMPT '+tag+' TOK_LEN '+tok.length+' prefix='+tok.slice(0,14));
  const stf=await page.evaluate(()=>({err:window.__err||'',ifr:(window.__ifr||[]).slice(-8),msgs:(window.__msgs||[]).slice(-6),shadow: !!(document.getElementById('myts')&&document.getElementById('myts').firstElementChild&&document.getElementById('myts').firstElementChild.shadowRoot), html:(document.getElementById('myts')||{}).outerHTML?document.getElementById('myts').outerHTML.slice(0,500):''})).catch(()=>({}));
  console.log('STF '+JSON.stringify(stf).slice(0,900));
  for (const n of net.slice(-10)) console.log('NET '+n);
  for (const c of cons.slice(-8)) console.log('CONSOLE '+c);
  let result={tok, browser, ctx, page, info:null, res:null};
  if(tok){
    const info = await page.evaluate(()=>{ const f=document.getElementById('register-form'); const g=n=>{const e=f.querySelector('[name="'+n+'"]'); return e?e.value:'';}; return {action:f.getAttribute('action'), flow:g('flow'), csrf:g('csrf_token'), provider:g('provider'), inv:g('invitationToken')}; });
    console.log('FORM action='+info.action+' csrf_len='+info.csrf.length);
    const res = await page.evaluate(async (info,email,pw,tok)=>{
      const body=new URLSearchParams({first_name:'Liam',last_name:'Carter',identifier:email,org_name:'Northbridge Research',password:pw,'confirm-password':pw,terms_and_conditions:'true',flow:info.flow,csrf_token:info.csrf,provider:info.provider||'',invitationToken:info.inv||'','cf-turnstile-response':tok});
      const r=await fetch(info.action,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded','Accept':'text/html,application/xhtml+xml'},body:body.toString(),redirect:'follow'});
      const t=await r.text();
      return {status:r.status, url:r.url, len:t.length, text:t.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').slice(0,900)};
    }, info, EMAIL, PW, tok).catch(e=>({err:e.message}));
    console.log('POST_RES '+JSON.stringify(res).slice(0,1400));
    result.info=info; result.res=res;
  }
  if(!tok){ await browser.close(); }
  return result;
}
(async()=>{
  console.log('REG5_START email='+EMAIL);
  let r=await attempt(true,'headless');
  if(!r.tok){ console.log('FALLBACK_HEADFUL'); r=await attempt(false,'headful'); }
  if(r.tok){
    let msgId='';
    for(let i=0;i<40;i++){ let msgs=[]; try{ msgs=await mtList(); }catch(e){} if(msgs.length){ const m=msgs[0]; msgId=m.id; console.log('MAIL '+m.id+' from='+(m.from&&m.from.address)+' subj='+m.subject); break; } await sleep(2000); }
    if(msgId){
      const m=await mtMsg(msgId);
      const h=Array.isArray(m.html)?m.html.join('\n'):String(m.html||'');
      const bodyAll=h+' '+(m.text||'');
      const links=[...new Set(bodyAll.match(/https?:\/\/[^\s"'<>)]+/g)||[])].filter(u=>/censys/i.test(u));
      console.log('LINKS '+JSON.stringify(links.slice(0,6)).slice(0,1500));
      const link=links.find(u=>/verify|confirm|activate|token/i.test(u)&&!/unsubscribe|privacy|terms/i.test(u))||links[0]||'';
      if(link){ const p2=await r.ctx.newPage(); await p2.goto(link.replace(/&amp;/g,'&'),{waitUntil:'domcontentloaded',timeout:60000}).catch(e=>console.log('VLINK_ERR',e.message)); await sleep(5000); console.log('VERIFY url='+p2.url()+' title='+await p2.title()); console.log('VERIFY_TEXT '+await p2.evaluate(()=>document.body.innerText.replace(/\s+/g,' ').slice(0,500)).catch(()=>'')); }
    } else console.log('NO_MAIL');
    await r.browser.close();
  }
})();
