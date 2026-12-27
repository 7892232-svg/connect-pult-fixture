// P3 offline browser-compatible seam. No fetch, no production URL or profile loader.
export const OP='pult.fixture.status.v1';
export const RQ='dimon-p3/fiction/read-only/request/v1',RP='dimon-p3/fiction/read-only/reply/v1';
const enc=new TextEncoder(),hex=a=>Array.from(a,x=>x.toString(16).padStart(2,'0')).join('');
const fields={cpu:100,ram_mib:2**30,free_gib:2**40,data_free_gib:2**40,rx_mib:2**52,tx_mib:2**52};
const services=['Монитор донора','Табло iPad','Файлы Samba'];
const states=new Set(['active','inactive','failed','activating','deactivating','reloading','unknown']);
function exact(o,k){return o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join('\0')===[...k].sort().join('\0');}
export function checkStatus(d,now){
 if(!exact(d,['at','units',...Object.keys(fields)])||typeof d.at!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\+03:00$/.test(d.at))throw Error('FIELDS');
 const t=Date.parse(d.at);if(!Number.isFinite(t)||new Date(t+10800000).toISOString().slice(0,19)!==d.at.slice(0,19)||t<now-30000||t>now+3000)throw Error('STALE');
 for(const [k,l] of Object.entries(fields)){if(d[k]!==null&&(!Number.isFinite(d[k])||d[k]<0||d[k]>l))throw Error('RANGE');}
 if(!exact(d.units,services)||Object.values(d.units).some(x=>!states.has(x)))throw Error('UNIT');
 return d;
}
export async function makeRequest(c,now){
 if(!/^[a-f0-9]{32}$/.test(c.sid)||c.req.length!==32||c.resp.length!==32||hex(c.req)===hex(c.resp)||!Number.isSafeInteger(c.end)||c.end-now<6000)throw Error('CONFIG');
 const challenge=hex(crypto.getRandomValues(new Uint8Array(16)));const exp=Math.min(Math.floor(now/1000)+25,Math.floor(c.end/1000));
 const key=await crypto.subtle.importKey('raw',c.req,'AES-GCM',false,['encrypt']),iv=crypto.getRandomValues(new Uint8Array(12));
 const clear=enc.encode(JSON.stringify({op:OP,session:c.sid,c:challenge,exp}));
 const ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(RQ),tagLength:128},key,clear));
 const packet=new Uint8Array(12+ct.length);packet.set(iv);packet.set(ct,12);
 return {packet,challenge,exp};
}
export async function openReply(c,r,packet,now,signal){
 if(signal?.aborted||now>=c.end||now>r.exp*1000||packet.length<29||packet.length>2048)throw Error('WINDOW');
 const key=await crypto.subtle.importKey('raw',c.resp,'AES-GCM',false,['decrypt']);
 const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:packet.subarray(0,12),additionalData:enc.encode(RP),tagLength:128},key,packet.subarray(12));
 const d=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));
 if(!exact(d,['op','session','c','exp','kind','status'])||d.op!==OP||d.session!==c.sid||d.c!==r.challenge||d.exp!==r.exp||d.kind!=='FICTION_ONLY'||signal?.aborted)throw Error('SCOPE');
 return checkStatus(d.status,now);
}
