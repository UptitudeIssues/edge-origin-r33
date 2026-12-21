const puppeteer = require('puppeteer-core');
const H5='5f0a6d0237b9139f3b52fd196a7ce5f99414fa13edf8f99fec77c08d6b76c93e';
const CF='e0d4ef6845c5e4a4f908ea378e8b46b0188dd5ae53e95c9771dbbb083aab78e9';
(async()=>{
  const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-blink-features=AutomationControlled']});
  const page = await browser.newPage();
  await page.setViewport({width:1366,height:1200});
  await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36');
  await page.setExtraHTTPHeaders({'Accept-Language':'en-US,en;q=0.9'});
  await page.goto('https://platform.censys.io/certificates/'+H5,{waitUntil:'domcontentloaded',timeout:60000}).catch(e=>console.log('GOTO_ERR',e.message));
  await new Promise(r=>setTimeout(r,12000));
  console.log('PAGE '+page.url()+' title='+await page.title());
  // 1) manifest analysis
  const man = await page.evaluate(async ()=>{
    const r=await fetch('/assets/manifest-185d879c.js'); const t=await r.text();
    const out={len:t.length};
    for (const key of ['api.certificates.$id.pivots','api.certificates.$id.related-assets','related-assets','historyLimitDays']) {
      const i=t.indexOf(key); out[key]= i>=0? t.slice(Math.max(0,i-300), i+500):null;
    }
    return out;
  }).catch(e=>({err:e.message}));
  console.log('MANIFEST '+JSON.stringify(man).slice(0,5000));
  // 2) fetch candidate chunks that mention related-assets / historyLimitDays
  const chunks = await page.evaluate(async ()=>{
    const r=await fetch('/assets/manifest-185d879c.js'); const t=await r.text();
    // find import paths near 'related-assets'
    const files=[...new Set(t.match(/assets\/[A-Za-z0-9_.\-]+\.js/g)||[])];
    const out={files:files.length, hits:{}};
    const cands=files.filter(f=>/route|pivot|Pivot|cert|Cert|asset|Asset|history|History/i.test(f)).slice(0,40);
    for (const f of cands){
      let x=''; try{ x=await (await fetch('/'+f)).text(); }catch(e){continue;}
      const near=[];
      for (const kw of ['related-assets','historyLimitDays','historyDays','includeHistory','days=']) {
        let p=0; let c=0;
        while((p=x.indexOf(kw,p))>=0 && c<3){ near.push(kw+'@'+x.slice(Math.max(0,p-160),p+260)); p+=kw.length; c++; }
      }
      if (near.length) out.hits[f]=near.slice(0,8);
    }
    return out;
  }).catch(e=>({err:e.message}));
  console.log('CHUNKS '+JSON.stringify(chunks).slice(0,7000));
  // 3) related-assets calls
  const call = async (path)=>{
    const r = await page.evaluate(async (p)=>{ const resp=await fetch(p,{headers:{'Accept':'*/*'}}); const t=await resp.text(); return {s:resp.status,len:t.length,t}; }, path);
    return r;
  };
  const c1 = await call('/api/certificates/'+CF+'/related-assets');
  console.log('REL_CF status='+c1.s+' len='+c1.len+' :: '+c1.t.slice(0,1800));
  const c2 = await call('/api/certificates/'+H5+'/related-assets');
  console.log('REL_E5 status='+c2.s+' len='+c2.len+' :: '+c2.t.slice(0,1200));
  for (const qs of ['?historyLimitDays=365','?historyDays=365','?days=365','?history=true','?includeHistory=true','?timeRange=365d']) {
    const c = await call('/api/certificates/'+H5+'/related-assets'+qs);
    const tot=(c.t.match(/"total_hits":\s*(\d+)/)||[])[1]; const hl=(c.t.match(/"historyLimitDays":\s*(\d+)/)||[])[1];
    console.log('REL_E5 '+qs+' status='+c.s+' len='+c.len+' total='+tot+' histLimit='+hl+' snip='+c.t.slice(0,160));
  }
  // 4) search.data with right field
  const sq = async (q)=>{
    const r = await page.evaluate(async (q)=>{ const u='/api/search.data?q='+encodeURIComponent(q)+'&_routes=routes%2Fapi.search'; const resp=await fetch(u,{headers:{'Accept':'*/*'}}); const t=await resp.text(); return {s:resp.status,len:t.length,t}; }, q);
    const th=(r.t.match(/"total_hits",(\d+)/)||[])[1];
    const ips=[...new Set(r.t.match(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g)||[])].slice(0,20);
    console.log('SQ '+q+' status='+r.s+' len='+r.len+' th_raw='+th+' ips='+JSON.stringify(ips)+' snip='+r.t.slice(0,300));
    return r;
  };
  await sq('host.services.tls.fingerprint_sha256: "'+CF+'"');
  await sq('host.services.tls.fingerprint_sha256: "'+H5+'"');
  await sq('cert.fingerprint_sha256: "'+H5+'"');
  await browser.close();
})();
