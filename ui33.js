const puppeteer = require('puppeteer-core');
const { decode } = require('turbo-stream');
const H5='5f0a6d0237b9139f3b52fd196a7ce5f99414fa13edf8f99fec77c08d6b76c93e';
async function decodeText(text){
  const stream=new ReadableStream({start(c){c.enqueue(new TextEncoder().encode(text)); c.close();}});
  try { return await decode(stream); } catch(e){ return {__err:String(e.message)}; }
}
async function runQ(page,q){
  const r = await page.evaluate(async (q)=>{
    const u='/api/search.data?q='+encodeURIComponent(q)+'&_routes=routes%2Fapi.search';
    const resp=await fetch(u,{headers:{'Accept':'*/*'}});
    const t=await resp.text();
    return {status:resp.status, len:t.length, text:t};
  }, q);
  const dec=await decodeText(r.text);
  let results=null; const stack=[dec];
  while(stack.length){const o=stack.pop(); if(!o||typeof o!=='object')continue; if(!Array.isArray(o)&&'total_hits' in o&&'hits' in o){results=o;break;} for(const k of Object.keys(o))stack.push(o[k]);}
  let summary;
  if(results){ summary={total:results.total_hits, nhits:(results.hits||[]).length, errors:results.errors}; }
  else { summary={raw:JSON.stringify(dec).slice(0,500)}; }
  let ips=[];
  if(results&&results.hits){ for(const h of results.hits){ const s=JSON.stringify(h); const m=s.match(/"ip":"((?:\d{1,3}\.){3}\d{1,3})"/); if(m)ips.push(m[1]); else { const m2=s.match(/\b(?:\d{1,3}\.){3}\d{1,3}\b/); if(m2)ips.push(m2[0]); } } }
  return {status:r.status, len:r.len, summary, ips:[...new Set(ips)].slice(0,30), results};
}
(async()=>{
  const mode = process.env.MODE || 'ui';
  const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-blink-features=AutomationControlled']});
  const page = await browser.newPage();
  await page.setViewport({width:1366,height:1200});
  await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36');
  await page.setExtraHTTPHeaders({'Accept-Language':'en-US,en;q=0.9'});
  const cap=[];
  page.on('response', async r=>{
    const u=r.url();
    if (/\/api\//.test(u) && !/\.(js|css|png|svg|woff2?|ico|webp)(\?|$)/.test(u)) {
      let t=''; try{ t=(await r.text()).slice(0,80000);}catch(e){}
      cap.push({u:u.slice(0,300), s:r.status(), t});
    }
  });
  const resp = await page.goto('https://platform.censys.io/certificates/'+H5,{waitUntil:'domcontentloaded',timeout:60000}).catch(e=>{console.log('GOTO_ERR',e.message);return null;});
  await new Promise(r=>setTimeout(r,13000));
  console.log('PAGE status='+(resp?resp.status():'none')+' url='+page.url()+' title='+await page.title());
  if (mode==='ui') {
    const bundleInfo = await page.evaluate(async ()=>{
      const srcs=[...document.querySelectorAll('script[src]')].map(s=>s.src);
      const pre=[...document.querySelectorAll('link[rel=modulepreload]')].map(l=>l.href);
      const all=[...new Set([...srcs,...pre])].filter(u=>/\.js(\?|$)/.test(u));
      const out={count:all.length, all:all.slice(0,30).map(x=>x.slice(-90)), hits:{}};
      for (const u of all.slice(0,30)) {
        let t=''; try{ const r=await fetch(u); t=await r.text(); }catch(e){ out.hits['ERR '+u]=e.message; continue; }
        const routes=[...new Set(t.match(/\/api\/[a-zA-Z0-9_.\-\/%]+/g)||[])];
        const rel=routes.filter(x=>/pivot|host|cert|search|histor|doc|asset|pivot/i.test(x));
        const pivot=[...new Set(t.match(/.{0,60}pivot.{0,80}/gi)||[])].slice(0,12);
        const hostkeys=[...new Set(t.match(/hosts?[A-Za-z_]*\s*[:=]/g)||[])].slice(0,10);
        if(rel.length||pivot.length) out.hits[u.slice(-70)]={size:t.length, routes:rel.slice(0,50), pivot, hostkeys};
      }
      return out;
    }).catch(e=>({err:e.message}));
    console.log('BUNDLES '+JSON.stringify(bundleInfo).slice(0,7000));
    const tabs = await page.evaluate(()=>{
      const out=[];
      for (const e of document.querySelectorAll('button,[role=tab],a,[role=button],summary')) {
        const t=(e.innerText||e.textContent||'').trim().replace(/\s+/g,' ');
        if (t && t.length<60 && /pivot|host|histor|view|summar|cert/i.test(t)) out.push({tag:e.tagName, role:e.getAttribute('role'), t, href:e.getAttribute('href'), cls:(e.className||'').toString().slice(0,40)});
      }
      return out.slice(0,50);
    });
    console.log('TABS '+JSON.stringify(tabs).slice(0,4000));
    const bodyText = await page.evaluate(()=>document.body.innerText.replace(/\s+/g,' '));
    console.log('BODYTEXT_TAIL '+bodyText.slice(-1800));
    const clicked = await page.evaluate(()=>{
      const cands=[...document.querySelectorAll('button,[role=tab],a,[role=button],div,span')].filter(e=>{
        const own=[...e.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join('').trim();
        return /^pivots?$/i.test(own);
      });
      if(!cands.length) return 'NONE';
      const e=cands[cands.length-1];
      e.scrollIntoView(); (e.closest('button,[role=tab],a,[role=button]')||e).click();
      return 'CLICK '+e.tagName+' text='+(e.innerText||'').trim().slice(0,60);
    });
    console.log('PIVOT_CLICK '+clicked);
    await new Promise(r=>setTimeout(r,7000));
    console.log('TEXT_AFTER_PIVOT '+await page.evaluate(()=>document.body.innerText.replace(/\s+/g,' ').slice(-2600)));
    const clicked2 = await page.evaluate(()=>{
      const cands=[...document.querySelectorAll('a,button,[role=button],[role=tab]')].filter(e=>/view hosts|hosts\s*\(?\d*\)?/i.test((e.innerText||'').trim()) && (e.innerText||'').trim().length<40);
      if(!cands.length) return 'NONE';
      const e=cands[0]; e.scrollIntoView(); e.click();
      return 'CLICK2 '+e.tagName+' '+(e.innerText||'').trim().slice(0,60);
    });
    console.log('HOSTS_CLICK '+clicked2);
    await new Promise(r=>setTimeout(r,8000));
    console.log('TEXT_AFTER_HOSTS '+await page.evaluate(()=>document.body.innerText.replace(/\s+/g,' ').slice(-1800)));
    for (const c of cap) console.log('XHR '+c.s+' '+c.u+' :: '+c.t.replace(/\s+/g,' ').slice(0,1500));
  } else {
    const r1=await runQ(page,'host.ip: "54.215.31.113"');
    console.log('Q1 host.ip54 '+JSON.stringify({status:r1.status,len:r1.len,total:r1.summary.total,nhits:r1.summary.nhits,ips:r1.ips,errors:r1.summary.errors,raw:r1.summary.raw}).slice(0,700));
    let calfps=[];
    if (r1.results&&r1.results.hits){
      const s=JSON.stringify(r1.results.hits[0]);
      calfps=[...new Set(s.match(/\b[a-f0-9]{64}\b/g)||[])];
      console.log('HIT1_SHAS '+JSON.stringify(calfps.slice(0,10))+' LEN '+s.length);
      const mi=s.indexOf('"cert"'); if(mi>=0) console.log('HIT1_CERT '+s.slice(mi,mi+600));
      const mi2=s.indexOf('"tls"'); if(mi2>=0) console.log('HIT1_TLS '+s.slice(mi2,mi2+500));
    }
    const r2=await runQ(page,'host.services.cert.fingerprint_sha256: "5f0a6d0237b9139f3b52fd196a7ce5f99414fa13edf8f99fec77c08d6b76c93e"');
    console.log('Q2 certfp_E5 '+JSON.stringify({status:r2.status,total:r2.summary.total,nhits:r2.summary.nhits,ips:r2.ips,errors:r2.summary.errors,raw:r2.summary.raw}).slice(0,700));
    if (r2.results&&r2.results.hits&&r2.results.hits.length) console.log('Q2_HITS '+JSON.stringify(r2.results.hits).slice(0,3000));
    const r3=await runQ(page,'host.services.cert.fingerprint_sha256: "e0d4ef6845c5e4a4f908ea378e8b46b0188dd5ae53e95c9771dbbb083aab78e9"');
    console.log('Q3 certfp_CF '+JSON.stringify({status:r3.status,total:r3.summary.total,nhits:r3.summary.nhits,ips:r3.ips,errors:r3.summary.errors,raw:r3.summary.raw}).slice(0,700));
    if (r3.results&&r3.results.hits&&r3.results.hits.length) console.log('Q3_HITS '+JSON.stringify(r3.results.hits).slice(0,1500));
    if (calfps.length){
      const r4=await runQ(page,'host.services.cert.fingerprint_sha256: "'+calfps[0]+'"');
      console.log('Q4 calfp '+calfps[0].slice(0,12)+' '+JSON.stringify({status:r4.status,total:r4.summary.total,nhits:r4.summary.nhits,ips:r4.ips,errors:r4.summary.errors,raw:r4.summary.raw}).slice(0,700));
    }
    for (const c of cap) console.log('XHR '+c.s+' '+c.u+' :: len='+c.t.length+' '+c.t.replace(/\s+/g,' ').slice(0,200));
  }
  await browser.close();
})();
