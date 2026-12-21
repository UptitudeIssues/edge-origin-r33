const puppeteer = require('puppeteer-core');
const { decode } = require('turbo-stream');
const H5='5f0a6d0237b9139f3b52fd196a7ce5f99414fa13edf8f99fec77c08d6b76c93e';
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
  const runQ = async (q)=>{
    const r = await page.evaluate(async (q)=>{ const u='/api/search.data?q='+encodeURIComponent(q)+'&_routes=routes%2Fapi.search'; const resp=await fetch(u,{headers:{'Accept':'*/*'}}); const t=await resp.text(); return {s:resp.status,len:t.length,t}; }, q);
    if (r.s!==200 || r.len<300) { console.log('Q ['+q+'] status='+r.s+' len='+r.len+' raw='+r.t.slice(0,240)); return null; }
    const res=findResults(await decodeText(r.t));
    if (!res){ console.log('Q ['+q+'] nodecode'); return null; }
    const hits=res.hits||[];
    const ips=[...new Set(JSON.stringify(hits).match(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g)||[])].slice(0,20);
    console.log('Q ['+q+'] total_hits='+res.total_hits+' nhits='+hits.length+' errors='+JSON.stringify(res.errors||[])+' ips='+JSON.stringify(ips));
    return res;
  };
  const r1=await runQ('host.ip: "104.20.21.86"');
  let fp='';
  if (r1 && r1.hits && r1.hits.length) {
    const h=r1.hits[0]; const host=(h.host&&h.host.host)?h.host.host:(h.host||h);
    const svcs=host.services||[];
    console.log('HOST_KEYS '+Object.keys(host).join(',')+' NSVC '+svcs.length);
    const s443=svcs.filter(s=>String(s.port)==='443');
    for (const s of s443) {
      const c=s.cert, t=s.tls;
      console.log('SVC443 port='+s.port+' proto='+s.protocol+' certNull='+(c===null)+' tlsNull='+(t===null));
      if (c) { console.log('CERT_KEYS '+Object.keys(c).join(',')); console.log('CERT_SHA256 '+c.fingerprint_sha256+' NAMES='+JSON.stringify((c.names||[]).slice(0,6))); if(c.fingerprint_sha256) fp=c.fingerprint_sha256; }
      if (t) { console.log('TLS_KEYS '+Object.keys(t).join(',')); console.log('TLS_SHA '+t.fingerprint_sha256+' PC='+(t.presented_chain?JSON.stringify(t.presented_chain).slice(0,300):'null')+' FPDUMP '+JSON.stringify(t).slice(0,600)); if(!fp&&t.fingerprint_sha256) fp=t.fingerprint_sha256; }
    }
    if (!fp) { const m=JSON.stringify(h).match(/\b[a-f0-9]{64}\b/g)||[]; console.log('ANY_SHA '+JSON.stringify([...new Set(m)].slice(0,8))); }
  }
  if (fp) {
    await runQ('host.services.tls.fingerprint_sha256 = "'+fp+'"');
    await runQ('host.services.cert.fingerprint_sha256 = "'+fp+'"');
  } else { console.log('NO_FP_FROM_HOST_RECORD'); }
  const c = await page.evaluate(async (p)=>{ const resp=await fetch(p,{headers:{'Accept':'*/*'}}); const t=await resp.text(); return {s:resp.status,t}; }, '/api/certificates/'+H5+'/related-assets');
  const th=(c.t.match(/"total_hits":\s*(\d+)/)||[])[1]; const hl=(c.t.match(/"historyLimitDays":\s*(\d+)/)||[])[1];
  console.log('REL_E5 status='+c.s+' total='+th+' hist='+hl+' raw='+c.t.slice(0,200));
  await browser.close();
})();
