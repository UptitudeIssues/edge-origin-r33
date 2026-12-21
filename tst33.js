const EMAIL=process.env.REG_EMAIL||'', PW=process.env.REG_PW||'', MTOK=process.env.MT_TOKEN||'', TOKEN=(process.argv[2]||'').trim();
const IUA='Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.6.3 Mobile/15E148 Safari/604.1';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function mtMsg(id){ const r=await fetch('https://api.mail.tm/messages/'+id,{headers:{'Authorization':'Bearer '+MTOK,'Accept':'application/json'}}); return await r.json().catch(()=>({})); }
async function mtList(){ const r=await fetch('https://api.mail.tm/messages',{headers:{'Authorization':'Bearer '+MTOK,'Accept':'application/json'}}); const j=await r.json().catch(()=>({})); return j['hydra:member']||[]; }
(async()=>{
  console.log('TST_START tolen='+TOKEN.length+' email='+EMAIL);
  const g=await fetch('https://accounts.censys.io/register',{headers:{'User-Agent':IUA,'Accept':'text/html,application/xhtml+xml'},redirect:'follow'});
  const html=await g.text();
  const sc = g.headers.getSetCookie? g.headers.getSetCookie(): [];
  console.log('GET register status='+g.status+' len='+html.length+' cookies='+sc.map(c=>c.split('=')[0]).join(','));
  const flow=(html.match(/name="flow"[^>]*value="([^"]+)"/)||html.match(/value="([^"]+)"[^>]*name="flow"/)||html.match(/register\?flow=([0-9a-f-]{36})/)||[])[1]||'';
  const csrf=(html.match(/name="csrf_token"[^>]*value="([^"]+)"/)||html.match(/value="([^"]+)"[^>]*name="csrf_token"/)||[])[1]||'';
  console.log('FLOW '+flow+' CSRF_LEN '+csrf.length);
  if(!flow||!csrf){ console.log('PAGE_HEAD '+html.replace(/\s+/g,' ').slice(0,500)); }
  const cookie=sc.map(c=>c.split(';')[0]).join('; ');
  const body=new URLSearchParams({first_name:'Liam',last_name:'Carter',identifier:EMAIL,org_name:'Northbridge Research',password:PW,'confirm-password':PW,terms_and_conditions:'true',flow,csrf_token:csrf,provider:'',invitationToken:'',token:TOKEN,'cf-turnstile-response':TOKEN});
  const p=await fetch('https://accounts.censys.io/register?flow='+encodeURIComponent(flow),{method:'POST',headers:{'User-Agent':IUA,'Accept':'text/html,application/json','Content-Type':'application/x-www-form-urlencoded','Referer':'https://accounts.censys.io/register?flow='+flow,'Cookie':cookie},body:body.toString(),redirect:'manual'});
  const loc=p.headers.get('location')||''; const psc=p.headers.getSetCookie?p.headers.getSetCookie():[];
  const pt=await p.text();
  console.log('POST status='+p.status+' location='+loc+' cookies='+psc.map(c=>c.split('=')[0]).join(','));
  console.log('POST_BODY '+pt.replace(/\s+/g,' ').slice(0,1500));
  if(loc && /^https?:/.test(loc)){ const f=await fetch(loc,{headers:{'User-Agent':IUA,'Cookie':cookie}}); console.log('FOLLOW '+f.status+' '+f.url+' len='+(await f.text()).length); }
  // poll mail.tm
  let msgId='';
  for(let i=0;i<40;i++){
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
      const v=await fetch(link.replace(/&amp;/g,'&'),{headers:{'User-Agent':IUA},redirect:'follow'});
      const vt=await v.text();
      console.log('VERIFY status='+v.status+' final='+v.url+' len='+vt.length+' text='+vt.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').slice(0,300));
    }
  } else console.log('NO_MAIL');
})();
