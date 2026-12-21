const puppeteer = require('puppeteer-core');
const { decode } = require('turbo-stream');
const H5='5f0a6d0237b9139f3b52fd196a7ce5f99414fa13edf8f99fec77c08d6b76c93e';
const CF='e0d4ef6845c5e4a4f908ea378e8b46b0188dd5ae53e95c9771dbbb083aab78e9';
async function decodeText(text){
  const stream=new ReadableStream({start(c){c.enqueue(new TextEncoder().encode(text)); c.close();}});
  try { return await decode(stream); } catch(e){ return {__err:String(e.message)}; }
}
function findResults(dec){ let r=null; const st=[dec]; while(st.length){const o=st.pop(); if(!o||typeof o!=='object')continue; if(!Array.isArray(o)&&'total_hits' in o&&'hits' in o){r=o;break;} for(const k of Object.keys(o))st.push(o[k]);} return r; }
(async()=>{
  const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-blink-features=AutomationControlled']});
  const page = await browser.newPage();
  await page.setViewport({width:1366,height:1200});
  await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36');
  await page.setExtraHTTPHeaders({'Accept-Language':'en-US,en;q=0.9'});
  await page.goto('https://platform.censys.io/certificates/'+H5,{waitUntil:'domcontentloaded',timeout:60000}).catch(e=>console.log('GOTO_ERR',e.message));
  await new Promise(r=>setTimeout(r,12000));
  console.log('PAGE '+page.url()+' title='+await page.title());
  const runQ = async (q)=>{
    const r = await page.evaluate(async (q)=>{ const u='/api/search.data?q='+encodeURIComponent(q)+'&_routes=routes%2Fapi.search'; const resp=await fetch(u,{headers:{'Accept':'*/*'}}); const t=await resp.text(); return {s:resp.status,len:t.length,t}; }, q);
    if (r.s!==200 || r.len<300) { console.log('Q ['+q+'] status='+r.s+' len='+r.len+' raw='+r.t.slice(0,300)); return null; }
    const dec=await decodeText(r.t); const res=findResults(dec);
    if (!res){ console.log('Q ['+q+'] nodecode raw='+r.t.slice(0,300)); return null; }
    const hits=(res.hits||[]);
    const ips=[]; const sum=[];
    for(const h of hits){
      const s=JSON.stringify(h);
      const ip=(s.match(/"ip":"((?:\d{1,3}\.){3}\d{1,3})"/)||[])[1];
      const hn=(s.match(/"hostname":"([^"]+)"/)||[])[1];
      const port=(s.match(/"port":(\d+)/)||[])[1];
      sum.push({ip:ip||null,hostname:hn||null,port:port||null});
      if(ip)ips.push(ip);
    }
    console.log('Q ['+q+'] status=200 total_hits='+res.total_hits+' nhits='+hits.length+' errors='+JSON.stringify(res.errors||[])+' datasets='+JSON.stringify(res.query_datasets||[])+' SUM='+JSON.stringify(sum).slice(0,900));
    return {res,hits};
  };
  await runQ('host.services.tls.fingerprint_sha256: "'+CF+'"');
  await runQ('host.services.cert.fingerprint_sha256: "'+CF+'"');
  await runQ('host.services.tls.fingerprint_sha256: "'+H5+'"');
  await runQ('host.services.cert.fingerprint_sha256: "'+H5+'"');
  await runQ('cert.fingerprint_sha256: "'+H5+'"');
  await browser.close();
})();
