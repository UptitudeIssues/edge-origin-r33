const puppeteer = require('puppeteer-core');
const H5='5f0a6d0237b9139f3b52fd196a7ce5f99414fa13edf8f99fec77c08d6b76c93e';
(async()=>{
  const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-blink-features=AutomationControlled']});
  const page = await browser.newPage();
  await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36');
  await page.goto('https://platform.censys.io/certificates/'+H5,{waitUntil:'domcontentloaded',timeout:60000}).catch(e=>console.log('GOTO_ERR',e.message));
  await new Promise(r=>setTimeout(r,9000));
  const r = await page.evaluate(async (p)=>{ const resp=await fetch(p,{headers:{'Accept':'*/*'}}); const t=await resp.text(); return {s:resp.status,t}; }, '/api/certificates/'+H5+'/data');
  console.log('DATA status='+r.s+' len='+r.t.length);
  try {
    const j=JSON.parse(r.t); const jj=j.json||j;
    const pick={}; for (const k of Object.keys(jj)) { const v=jj[k]; if (typeof v!=='object' || v===null) pick[k]=v; }
    console.log('TOP '+JSON.stringify(pick).slice(0,1200));
    console.log('KEYS '+Object.keys(jj).join(','));
    if (jj.ct) console.log('CT '+JSON.stringify(jj.ct).slice(0,400));
    if (jj.validation) console.log('VALIDATION '+JSON.stringify(jj.validation).slice(0,600));
    if (jj.zlint) console.log('ZLINT_KEYS '+Object.keys(jj.zlint||{}).join(','));
    for (const k of ['ever_seen_in_scan','added_at','modified_at','validated_at','parse_status','labels','names']) console.log(k+'='+JSON.stringify(jj[k]));
    // print raw JSON base64 for saving
    console.log('RAW_B64 '+Buffer.from(r.t).toString('base64').slice(0,0));
    require('fs').writeFileSync('/tmp/cert_data.json', r.t);
    console.log('SAVED_LEN '+r.t.length);
  } catch(e){ console.log('PARSE_ERR '+e.message+' head='+r.t.slice(0,300)); }
  await browser.close();
})();
