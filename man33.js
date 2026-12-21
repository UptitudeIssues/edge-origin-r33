const puppeteer = require('puppeteer-core');
const H5='5f0a6d0237b9139f3b52fd196a7ce5f99414fa13edf8f99fec77c08d6b76c93e';
(async()=>{
  const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-blink-features=AutomationControlled']});
  const page = await browser.newPage();
  await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36');
  await page.goto('https://platform.censys.io/certificates/'+H5,{waitUntil:'domcontentloaded',timeout:60000}).catch(e=>console.log('GOTO_ERR',e.message));
  await new Promise(r=>setTimeout(r,10000));
  const out = await page.evaluate(async ()=>{
    const t=await (await fetch('/assets/manifest-185d879c.js')).text();
    const re=/"id":"(routes\/[^"]+)","parentId":"[^"]*","path":"([^"]*)"/g; let m; const rows=[];
    while((m=re.exec(t))){ if(/cert|asset-profile|pivot|hosts/.test(m[1])||/cert|asset-profile/.test(m[2])) rows.push({id:m[1],path:m[2]}); }
    const mods={};
    for(const r of rows){
      const seg=t.slice(Math.max(0,t.indexOf('"'+r.id+'"')), t.indexOf('"'+r.id+'"')+1200);
      const mm=seg.match(/"module":"(\/assets\/[^"]+)"/); r.module=mm?mm[1]:null;
      if(r.module && /related-assets|pivots|\$id\"|\.\$id\.|certificates\.\$id$|asset/.test(r.id)){
        try{ const c=await (await fetch(r.module)).text();
          const apis=[...new Set(c.match(/\/api\/[A-Za-z0-9_.\-\/{}:$]+/g)||[])];
          const q=[...new Set(c.match(/[A-Za-z]*(?:history|History|atTime|at_time|days|Days|pivot|Pivot)[A-Za-z]*\s*=/g)||[])];
          r.size=c.length; r.apis=apis.slice(0,20); r.kw=q.slice(0,15);
          const urls=[...new Set(c.match(/[`"'][^`"']*\/api\/[^`"']*[`"']/g)||[])];
          r.urls=urls.slice(0,10);
        }catch(e){ r.err=e.message; }
      }
    }
    return rows;
  }).catch(e=>({err:e.message}));
  console.log('ROUTES '+JSON.stringify(out).slice(0,12000));
  await browser.close();
})();
