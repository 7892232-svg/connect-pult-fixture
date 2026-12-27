import {makeRequest,openReply} from './client.mjs';import {render} from './render.mjs';
// Safe placeholders; production/pilot deployment requires exact independent origins after approval.
const UI='https://7892232-svg.github.io',RELAY='https://fxt-872d3ee464f82c6a79f3545744fe74be.connect-pult-test.workers.dev';
const b64=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
const valid=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{43}$/.test(x);
export function parse(c,now){
 const keys=['format','role','base','origin','start','end','sid','device','read','write','req','resp'];
 if(!c||typeof c!=='object'||Array.isArray(c)||Object.keys(c).sort().join('\0')!==keys.sort().join('\0'))throw Error('Неверные поля профиля');
 if(window.top!==window.self||location.origin!==UI||!isSecureContext||c?.format!=='dim-fixture-p3'||c.role!=='phone-or-mac'||c.base!==RELAY||c.origin!==UI||!Number.isSafeInteger(c.start)||!Number.isSafeInteger(c.end)||c.end-c.start!==900000||now<c.start||now>=c.end||!/^[a-f0-9]{32}$/.test(c.sid)||!/^[a-f0-9]{32}$/.test(c.device)||!valid(c.read)||!valid(c.write)||c.read===c.write)throw Error('Неверный профиль или источник');
 const q=b64(c.req),r=b64(c.resp);if(q.length!==32||r.length!==32||c.req===c.resp)throw Error('Неверные ключи');
 return {...c,req:q,resp:r};
}
async function tx(c,dir,body,signal){
 const controller=new AbortController();const stop=()=>controller.abort();signal.addEventListener('abort',stop,{once:true});if(signal.aborted)controller.abort();
 const timer=setTimeout(()=>controller.abort(),4000);
 try{
 const r=await fetch(RELAY+'/v3/'+c.device+'/'+dir,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+(body?c.write:c.read),...(body?{'Content-Type':'application/octet-stream'}:{})},body,credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal});
 if(r.status!==200)return {status:r.status};
 const x=r.body?.getReader();if(!x)throw Error('Пустой ответ');let size=0;const out=new Uint8Array(2048);try{for(;;){let a=await x.read();if(a.done)break;if((size+a.value.length)>2048){await x.cancel();throw Error('Слишком большой ответ');}out.set(a.value,size);size+=a.value.length;}}finally{x.releaseLock();}
 return {status:r.status,bytes:out.slice(0,size)};
 }finally{clearTimeout(timer);signal.removeEventListener('abort',stop);}
}
export async function exchange(c,signal,pause=ms=>new Promise(r=>setTimeout(r,ms)),transport=tx,clock=()=>Date.now()){
 const q=await makeRequest(c,clock());if(signal.aborted)throw Error('Отменено');
 const put=await transport(c,'q',q.packet,signal);if(put.status!==201)throw Error('Запрос отклонён: '+put.status);
 for(let i=0;i<12&&clock()<=q.exp*1000&&!signal.aborted;i++){const r=await transport(c,'r',null,signal);
  if(r.status===204){await pause(1500);continue;}
  if(r.status!==200)throw Error('Ответ отклонён: '+r.status);
  const value=await openReply(c,q,r.bytes,clock(),signal);if(signal.aborted||clock()>q.exp*1000||clock()>=c.end)throw Error('Срок ответа истёк');return value;
 }throw Error('Нет свежего подтверждения');
}
export function freshRemaining(d,end,now){return Math.max(0,Math.min(30000-Math.max(0,now-Date.parse(d.at)),end-now));}
let active,staleTimer;
function setStatus(s){document.getElementById('fresh').textContent=s;}
function clear(){clearTimeout(staleTimer);render(document,null,Date.now());}
document.getElementById('go').onclick=async()=>{
 if(active)return;const input=document.getElementById('pair'),button=document.getElementById('go'),f=input.files[0];clear();if(!f||f.size>3000){setStatus('Выбери одноразовый профиль');return;}
 const ctl=new AbortController();active=ctl;button.disabled=true;
 try{const c=parse(JSON.parse(await f.text()),Date.now());input.value='';setStatus('Ожидаем подтверждение…');const d=await exchange(c,ctl.signal);if(ctl.signal.aborted||document.hidden)throw Error('Отменено');render(document,d,Date.now());staleTimer=setTimeout(()=>{clear();setStatus('Срок показаний истёк. Нужна новая проверка.');},freshRemaining(d,c.end,Date.now()));}
 catch{clear();setStatus('Обмен не подтверждён. Повтор только по новому нажатию.');}
 finally{input.value='';button.disabled=false;active=undefined;}
};
document.addEventListener('visibilitychange',()=>{if(document.hidden){active?.abort();clear();}});
