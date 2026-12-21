const puppeteer = require('puppeteer-core');
const H5='5f0a6d0237b9139f3b52fd196a7ce5f99414fa13edf8f99fec77c08d6b76c93e';
(async()=>{
  const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-blink-features=AutomationControlled']});
  const page = await browser.newPage();
  await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36');
  await page.setExtraHTTPHeaders({'Accept-Language':'en-US,en;q=0.9'});
  await page.goto('https://platform.censys.io/certificates/'+H5,{waitUntil:'domcontentloaded',timeout:60000}).catch(e=>console.log('GOTO_ERR',e.message));
  await new Promise(r=>setTimeout(r,11000));
  console.log('PAGE '+page.url());
  const mods = await page.evaluate(async ()=>{
    const out={};
    for (const f of ['/assets/route-DD9HT1jp.js','/assets/route-BE7T9P33.js','/assets/route-CrUK4HRu.js']) {
      try { const t=await (await fetch(f)).text(); out[f]=t.slice(0,2200); } catch(e){ out[f]='ERR '+e.message; }
    }
    return out;
  }).catch(e=>({err:e.message}));
  for (const k of Object.keys(mods)) console.log('MOD '+k+' :: '+String(mods[k]).replace(/\s+/g,' ').slice(0,1800));
  const call = async (path)=>{
    const r = await page.evaluate(async (p)=>{ const resp=await fetch(p,{headers:{'Accept':'*/*'}}); const t=await resp.text(); return {s:resp.status,len:t.length,t}; }, path);
    console.log('CALL '+path+' status='+r.s+' len='+r.len+' :: '+r.t.replace(/\s+/g,' ').slice(0,900));
  };
  await call('/api/certificates/'+H5+'/history/host');
  await call('/api/certificates/'+H5+'/history/host?at_time=2026-08-19T00:00:00Z');
  await call('/api/certificates/'+H5+'/history');
  await call('/api/certificates/'+H5+'/data');
  await call('/api/certificates/'+H5+'/pivots');
  await browser.close();
})();
