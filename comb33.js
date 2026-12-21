const puppeteer = require('puppeteer-core');
const EMAIL=process.env.REG_EMAIL||'', PW=process.env.REG_PW||'', MTOK=process.env.MT_TOKEN||'', TOKEN=(process.argv[2]||'').trim();
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function mtMsg(id){ const r=await fetch('https://api.mail.tm/messages/'+id,{headers:{'Authorization':'Bearer '+MTOK,'Accept':'application/json'}}); return await r.json().catch(()=>({})); }
async function mtList(){ const r=await fetch('https://api.mail.tm/messages',{headers:{'Authorization':'Bearer '+MTOK,'Accept':'application/json'}}); const j=await r.json().catch(()=>({})); return j['hydra:member']||[]; }
(async()=>{
  console.log('COMB_START tolen='+TOKEN.length+' prefix='+TOKEN.slice(0,12)+' email='+EMAIL);
  const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-blink-features=AutomationControlled']});
  const page = await browser.newPage();
  await page.setViewport({width:1366,height:900});
  await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36');
  await page.setExtraHTTPHeaders({'Accept-Language':'en-US,en;q=0.9'});
  await page.goto('https://accounts.censys.io/register',{waitUntil:'domcontentloaded',timeout:60000}).catch(e=>console.log('GOTO_ERR',e.message));
  let ok=false;
  for(let i=0;i<40;i++){ await sleep(500); ok=await page.evaluate(()=>!!document.getElementById('register-form')).catch(()=>false); if(ok) break; }
  console.log('FORM_READY '+ok+' url='+page.url());
  if(!ok){ console.log('PAGE '+await page.evaluate(()=>document.title+' | '+document.body.innerText.slice(0,300)).catch(()=>'')); await browser.close(); return; }
  await sleep(1500);
  const info = await page.evaluate(()=>{
    const f=document.getElementById('register-form');
    const g=n=>{ const e=f.querySelector('[name="'+n+'"]'); return e? e.value:''; };
    return {action:f.getAttribute('action'), flow:g('flow'), csrf:g('csrf_token'), provider:g('provider'), inv:g('invitationToken')};
  });
  console.log('FORM action='+info.action+' flow='+info.flow+' csrf_len='+info.csrf.length);
  if (TOKEN) {
    const res = await page.evaluate(async (info, email, pw, tok)=>{
      const body=new URLSearchParams({first_name:'Liam',last_name:'Carter',identifier:email,org_name:'Northbridge Research',password:pw,'confirm-password':pw,terms_and_conditions:'true',flow:info.flow,csrf_token:info.csrf,provider:info.provider||'',invitationToken:info.inv||'','cf-turnstile-response':tok});
      const r=await fetch(info.action,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded','Accept':'text/html,application/xhtml+xml'},body:body.toString(),redirect:'follow'});
      const t=await r.text();
      return {status:r.status, url:r.url, len:t.length, text:t.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').slice(0,1200)};
    }, info, EMAIL, PW, TOKEN).catch(e=>({err:e.message}));
    console.log('POST_RES '+JSON.stringify(res).slice(0,1600));
  } else { console.log('NO_TOKEN_SKIP_POST'); }
  let msgId='';
  for(let i=0;i<45;i++){
    let msgs=[]; try{ msgs=await mtList(); }catch(e){ console.log('MT_ERR '+e.message); }
    if(msgs.length){ const m=msgs[0]; msgId=m.id; console.log('MAIL '+m.id+' from='+(m.from&&m.from.address)+' subj='+m.subject); break; }
    await sleep(2000);
  }
  if(msgId){
    const m=await mtMsg(msgId);
    const h=Array.isArray(m.html)?m.html.join('\n'):String(m.html||'');
    const bodyAll=h+' '+(m.text||'');
    const links=[...new Set(bodyAll.match(/https?:\/\/[^\s"'<>)]+/g)||[])].filter(u=>/censys/i.test(u));
    console.log('LINKS '+JSON.stringify(links.slice(0,6)).slice(0,1500));
    const link=links.find(u=>/verify|confirm|activate|token/i.test(u)&&!/unsubscribe|privacy|terms/i.test(u))||links[0]||'';
    if(link){
      await page.goto(link.replace(/&amp;/g,'&'),{waitUntil:'domcontentloaded',timeout:60000}).catch(e=>console.log('VLINK_ERR',e.message));
      await sleep(5000);
      console.log('VERIFY url='+page.url()+' title='+await page.title());
      console.log('VERIFY_TEXT '+await page.evaluate(()=>document.body.innerText.replace(/\s+/g,' ').slice(0,500)).catch(()=>''));
    }
  } else console.log('NO_MAIL');
  await browser.close();
})();
