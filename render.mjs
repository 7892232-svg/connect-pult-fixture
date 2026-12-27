import {checkStatus} from './client.mjs';
const rows=[['CPU','cpu','%'],['Доступно памяти','ram_mib',' МиБ'],['Свободно на Debian','free_gib',' ГиБ'],['Свободно в общем хранилище','data_free_gib',' ГиБ'],['Принято интерфейсами','rx_mib',' МиБ'],['Передано интерфейсами','tx_mib',' МиБ']];
const words={active:'Работает',inactive:'Остановлена',failed:'Ошибка',activating:'Запускается',deactivating:'Останавливается',reloading:'Обновляется',unknown:'Неизвестно'};
export function model(d,now){checkStatus(d,now);return {metrics:rows.map(([l,k,u])=>[l,d[k]===null?'Неизвестно':d[k].toLocaleString('ru-RU')+u]),services:Object.entries(d.units).map(([k,v])=>[k,words[v]]),stamp:d.at.slice(11,19)+' МСК'};}
export function render(doc,d,now){
 const m=doc.getElementById('metrics'),s=doc.getElementById('services'),f=doc.getElementById('fresh');
 m.textContent='';s.textContent='';f.textContent='Нет подтверждённых данных';
 if(!d)return;
 const x=model(d,now);
 for(const [parent,cl,items] of [[m,'tile',x.metrics],[s,'row',x.services]])for(const [l,v] of items){
   const el=doc.createElement('div'),lab=doc.createElement('span'),val=doc.createElement('b');el.className=cl;lab.textContent=l;val.textContent=v;el.append(lab,val);parent.append(el);
 }
 f.textContent='ВЫМЫШЛЕННЫЕ ДАННЫЕ · '+x.stamp;
}
