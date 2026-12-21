const puppeteer = require('puppeteer-core');
const EMAIL=process.env.REG_EMAIL||'', PW=process.env.REG_PW||'', TOKEN=(process.argv[2]||'').trim();
const H5='5f0a6d0237b9139f3b52fd196a7ce5f99414fa13edf8f99fec77c08d6b76c93e';
const CF='e0d4ef6845c5e4a4f908ea378e8b46b0188dd5ae53e95c9771dbbb083aab78e9';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-blink-features=AutomationControlled']});
  const page = await browser.newPage();
  await page.setViewport({width:1366,height:900});
  await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36');
  await page.setExtraHTTPHeaders({'Accept-Language':'en-US,en;q=0.9'});
  // login
  await page.goto('https://accounts.censys.io/login',{waitUntil:'domcontentloaded',timeout:60000}).catch(e=>console.log('GOTO_ERR',e.message));
  let ok=false; for(let i=0;i<40;i++){ await sleep(500); ok=await page.evaluate(()=>!!document.querySelector('form')).catch(()=>false); if(ok)break; }
  console.log('LOGIN_PAGE '+ok+' url='+page.url()+' title='+await page.title());
  if(ok){
    const info = await page.evaluate(()=>{
      const f=document.querySelector('form'); const act=f?f.getAttribute('action'):'';
      const g=n=>{ const e=document.querySelector('[name="'+n+'"]'); return e? e.value:''; };
      const html=document.documentElement.innerHTML; const sk=(html.match(/"siteKey","(0x[^"]+)"/)||[])[1]||'';
      return {action:act, flow:g('flow'), csrf:g('csrf_token'), siteKey:sk};
    });
    console.log('LOGIN_FORM '+JSON.stringify(info));
    const res = await page.evaluate(async (info, email, pw, tok)=>{
      const body=new URLSearchParams({identifier:email,password:pw,flow:info.flow,csrf_token:info.csrf,provider:'',invitationToken:''});
      if(tok) body.set('cf-turnstile-response', tok);
      const r=await fetch(info.action||('/login?flow='+info.flow),{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded','Accept':'text/html,application/xhtml+xml'},body:body.toString(),redirect:'follow'});
      const t=await r.text();
      return {status:r.status,url:r.url,len:t.length,text:t.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').slice(0,600)};
    }, info, EMAIL, PW, TOKEN).catch(e=>({err:e.message}));
    console.log('LOGIN_POST '+JSON.stringify(res).slice(0,1000));
    await sleep(2500);
    console.log('AFTER_LOGIN url='+page.url()+' title='+await page.title());
    const cookies=(await page.cookies()).map(c=>c.name+'@'+c.domain).join(', ');
    console.log('COOKIES '+cookies.slice(0,600));
  }
  // platform session check
  await page.goto('https://platform.censys.io/certificates/'+H5,{waitUntil:'domcontentloaded',timeout:60000}).catch(e=>console.log('PGOTO_ERR',e.message));
  await sleep(9000);
  console.log('PLATFORM url='+page.url()+' title='+await page.title());
  const call = async (p)=>{ const r=await page.evaluate(async (p)=>{ const resp=await fetch(p,{headers:{'Accept':'*/*'}}); const t=await resp.text(); return {s:resp.status,t}; }, p); console.log('CALL '+p+' status='+r.s+' len='+r.t.length+' :: '+r.t.replace(/\s+/g,' ').slice(0,1000)); };
  await call('/api/certificates/'+H5+'/related-assets');
  await call('/api/certificates/'+H5+'/history');
  await call('/api/certificates/'+H5+'/history/host');
  await call('/api/certificates/'+H5+'/history/host?at_time=2026-08-19T12:00:00Z');
  await call('/api/certificates/'+H5+'/history/host?at_time=2026-09-01T00:00:00Z');
  await call('/api/certificates/'+H5+'/history/host?at_time=2026-12-20T00:00:00Z');
  await browser.close();
})();
