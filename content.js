(()=>{
if(window.__tgxExtLoaded)return;window.__tgxExtLoaded=true;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const S={scanning:false,stop:false,pick:false,phase:'',cur:'',pos:0,capAudio:null,capFile:null,status:'Готово',
 sel:{text:true,links:true,photo:true,video:true,audio:true,file:true}};
const map=new Map();
window.__tgxExt={S,map};

// ---------- hooks ----------
// Telegram Web сам запускает аудио (play) и скачивание файлов (клик по <a download>).
// Пока задан S.capAudio, расширение узнаёт, какой аудио-элемент запустился
// (воспроизведение при этом идёт как обычно). Пока задан S.capFile, клик по
// ссылке скачивания не сохраняет файл в «Загрузки», а отдаёт ссылку расширению.
// В остальное время оба метода работают как обычно.
const _play=HTMLMediaElement.prototype.play;
HTMLMediaElement.prototype.play=function(){if(S.capAudio)S.capAudio(this);return _play.apply(this,arguments)};
const _aclick=HTMLAnchorElement.prototype.click;
HTMLAnchorElement.prototype.click=function(){if(S.capFile&&this.hasAttribute('download')){S.capFile(this);return}return _aclick.apply(this,arguments)};

// ---------- helpers ----------
const press=el=>{try{el.scrollIntoView({block:'center'})}catch{}
 const o={bubbles:true,cancelable:true,view:window};
 for(const t of['pointerdown','mousedown','pointerup','mouseup','click'])el.dispatchEvent(new(t[0]==='p'?PointerEvent:MouseEvent)(t,o))};
const safe=s=>String(s||'').replace(/[^\p{L}\p{N} ._-]/gu,'_').slice(0,80)||'file';
const extOf=(type,def)=>{type=(type||'').toLowerCase();const m={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif','video/mp4':'mp4','video/webm':'webm','audio/mpeg':'mp3','audio/ogg':'ogg','audio/mp4':'m4a','audio/x-m4a':'m4a','audio/wav':'wav'};return m[type.split(';')[0]]||def};
const domIds=()=>[...document.querySelectorAll('.Message,.ActionMessage')].map(e=>+e.dataset.messageId).filter(Number.isInteger);
const save=(blob,name)=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)};
const setStatus=t=>{S.status=t};
const ft=async(url,opt,ms=40000)=>{const c=new AbortController(),t=setTimeout(()=>c.abort(),ms);try{return await fetch(url,{...(opt||{}),signal:c.signal})}finally{clearTimeout(t)}};
const withTimeout=(p,ms)=>Promise.race([p,new Promise((_,j)=>setTimeout(()=>j(new Error('timeout')),ms))]);

async function fetchRanged(url){
 const C=524288;
 const r0=await ft(url,{headers:{Range:'bytes=0-'+(C-1)}});
 const type=r0.headers.get('content-type')||'';
 if(r0.status===200)return{bytes:new Uint8Array(await r0.arrayBuffer()),type};
 if(r0.status!==206)throw new Error('http '+r0.status);
 const total=Number((r0.headers.get('content-range')||'').split('/')[1]);
 const first=new Uint8Array(await r0.arrayBuffer());
 if(!total||total<=first.length)return{bytes:first,type};
 const out=new Uint8Array(total);out.set(first,0);
 const n=Math.ceil(total/C);let next=1;
 const worker=async()=>{while(next<n){const i=next++,s=i*C,e=Math.min(total,s+C)-1;
  for(let t=0;t<3;t++){try{const r=await ft(url,{headers:{Range:`bytes=${s}-${e}`}});const b=new Uint8Array(await r.arrayBuffer());if(b.length!==e-s+1)throw 0;out.set(b,s);break}catch(x){if(t===2)throw new Error('chunk '+i);await sleep(500)}}}};
 await Promise.all(Array.from({length:6},worker));
 return{bytes:out,type};
}
async function getSrc(src){
 if(src.startsWith('blob:')){const b=await(await ft(src)).blob();return{bytes:new Uint8Array(await b.arrayBuffer()),type:b.type}}
 return fetchRanged(src);
}
function closeViewer(){const b=document.querySelector('#MediaViewer button[aria-label="Close"],.MediaViewer button[aria-label="Close"]');if(b)press(b)}

// ---------- collect ----------
function collect(){
 let added=0,prevEl=null;
 document.querySelectorAll('.Message,.ActionMessage').forEach(el=>{
  const id=+el.dataset.messageId;if(!Number.isInteger(id))return;
  let r=map.get(id);
  if(!r){r={id,type:el.classList.contains('ActionMessage')?'service':'message',date:'',time:'',sender:'',text:'',links:[],need:{},got:{},tries:{},blobs:[]};map.set(id,r);added++}
  const g=el.closest('.message-date-group'),d=g&&g.querySelector('.sticky-date');
  if(d&&d.textContent.trim())r.date=d.textContent.trim();
  const tm=el.querySelector('.message-time');if(tm){r.time=tm.textContent.trim();if(tm.title)r.timeTitle=tm.title}
  const sd=[...el.querySelectorAll('.message-title,.forward-title')].find(x=>!x.closest('.EmbeddedMessage'));
  if(sd&&sd.textContent.trim())r.sender=sd.textContent.trim();
  else if(!r.sender&&el.classList.contains('own'))r.sender='Вы';
  else if(!r.sender&&prevEl&&!el.classList.contains('first-in-group'))r.sender=(map.get(+prevEl.dataset.messageId)||{}).sender||'';
  prevEl=el;
  if(r.type==='service'){r.text=el.textContent.trim();return}
  const tc=el.querySelector('.text-content');
  if(tc){r.text=tc.innerText.trim();r.links=[...new Set([...el.querySelectorAll('.text-content a[href],.WebPage a[href]')].map(a=>a.href))]}
  const cnt=(k,n)=>{if(n>0)r.need[k]=Math.max(r.need[k]||0,n)};
  const mis=[...el.querySelectorAll('.media-inner')];
  const isVid=m=>m.querySelector('video,.message-media-duration');
  cnt('video',mis.filter(isVid).length+(el.querySelector('.RoundVideo')&&!mis.some(m=>m.closest('.RoundVideo'))?1:0));
  cnt('photo',mis.filter(m=>!isVid(m)&&!m.closest('.RoundVideo')&&m.querySelector('img')).length);
  cnt('audio',el.querySelectorAll('.Audio').length);
  cnt('file',[...el.querySelectorAll('.File')].filter(f=>!f.closest('.Audio')&&!f.classList.contains('Audio')).length);
 });
 return added;
}

// ---------- getters (по одному элементу: работают и для альбомов) ----------
async function getPhoto(mi){
 try{mi.scrollIntoView({block:'center'})}catch{}
 for(let i=0;i<30;i++){const im=mi.querySelector('img.full-media');if(im&&im.src){const x=await getSrc(im.src);return{...x,ext:extOf(x.type,'jpg')}}await sleep(200)}
 // запасной путь: открыть просмотрщик и взять оттуда оригинал
 press(mi);
 for(let i=0;i<40;i++){
  const v=document.querySelector('#MediaViewer img[src],.MediaViewer img[src]');
  const im=[...document.querySelectorAll('#MediaViewer img,.MediaViewer img')].filter(x=>x.src&&x.naturalWidth>300).sort((a,b)=>b.naturalWidth-a.naturalWidth)[0];
  if(im){try{const x=await getSrc(im.src);closeViewer();await sleep(300);return{...x,ext:extOf(x.type,'jpg')}}catch{break}}
  await sleep(250);
 }
 closeViewer();await sleep(300);
 return null;
}
async function getVideo(root){
 const q=()=>{const v=root.querySelector('video');return v&&v.src?v:null};
 try{root.scrollIntoView({block:'center'})}catch{}
 if(!q()){const dl=root.querySelector('.icon-download');if(dl)press(dl);for(let i=0;i<150&&!q();i++)await sleep(200)}
 for(let t=0;t<3&&!q();t++){press(root);for(let i=0;i<100&&!q();i++)await sleep(200);closeViewer();await sleep(300)}
 const v=q();if(!v)return null;
 const x=await getSrc(v.src);return{...x,ext:extOf(x.type,'mp4')};
}
async function getAudio(au){
 const btn=au.querySelector('.toggle-play,button');if(!btn)return null;
 let got=null;S.capAudio=a=>{got=a};press(btn);
 for(let i=0;i<50&&!got;i++)await sleep(200);S.capAudio=null;
 if(!got)return null;
 const src=got.currentSrc||got.src;try{got.pause()}catch{}
 const x=await getSrc(src);
 const t=au.querySelector('.title,.message-title');
 return{...x,ext:extOf(x.type,'mp3'),title:t&&t.textContent.trim()};
}
async function getFile(f){
 let cap=null;S.capFile=a=>{cap={href:a.href,name:a.getAttribute('download')}};
 press(f.querySelector('.icon-download')||f);
 for(let i=0;i<75&&!cap;i++)await sleep(200);S.capFile=null;
 if(!cap)return null;
 const b=await(await ft(cap.href)).blob();
 return{bytes:new Uint8Array(await b.arrayBuffer()),type:b.type,name:cap.name};
}
const GET={photo:getPhoto,video:getVideo,audio:getAudio,file:getFile};
function items(el,k){
 const mis=[...el.querySelectorAll('.media-inner')];
 const isVid=m=>m.querySelector('video,.message-media-duration');
 if(k==='photo')return mis.filter(m=>!isVid(m)&&!m.closest('.RoundVideo')&&m.querySelector('img'));
 if(k==='video'){const v=mis.filter(isVid);const rv=[...el.querySelectorAll('.RoundVideo')].filter(x=>!v.some(m=>x.contains(m)));return[...v,...rv]}
 if(k==='audio')return[...el.querySelectorAll('.Audio')];
 return[...el.querySelectorAll('.File')].filter(f=>!f.closest('.Audio')&&!f.classList.contains('Audio'));
}
const MAXTRY=2;
async function harvest(el,r){
 for(const k of['photo','video','audio','file']){
  if(!r.need[k]||!S.sel[k])continue;
  const its=items(el,k);
  for(let i=0;i<its.length&&!S.stop;i++){
   const key=k+':'+i;
   if(r.got[key]||(r.tries[key]||0)>=MAXTRY)continue;
   r.tries[key]=(r.tries[key]||0)+1;
   S.cur=`#${r.id} ${k} ${i+1}/${its.length}`+(r.tries[key]>1?' (повтор)':'');
   try{
    const y=await withTimeout(GET[k](its[i]),240000);
    if(y){const n=r.blobs.filter(b=>b.kind===k).length+1;
     const name=k==='audio'?`audio_${n}_${safe(y.title||'')}.${y.ext}`.replace(/\.(\w+)\.\1$/,'.$1'):k==='file'?`file_${n}_${safe(y.name||'file')}`:`${k}_${n}.${y.ext}`;
     r.blobs.push({kind:k,name,bytes:y.bytes});r.got[key]=1}
   }catch(e){S.capAudio=null;S.capFile=null;closeViewer()}
   if(!r.got[key]&&r.tries[key]<MAXTRY)await sleep(1500);
  }
 }
}
const gotCount=(r,k)=>Object.keys(r.got).filter(x=>x.startsWith(k+':')).length;
const pending=()=>{let n=0;for(const r of map.values())for(const k in r.need)if(S.sel[k])n+=Math.max(0,r.need[k]-gotCount(r,k));return n};

// ---------- scan ----------
async function goBottom(){
 const known=Math.max(0,...map.keys());
 for(let i=0;i<15&&!S.stop;i++){
  const ids=domIds();
  if(i>0&&ids.length&&Math.max(...ids)>=known-30)return;
  const b=document.querySelector('.ScrollDownButton button,.ScrollDownButton');
  if(b)press(b);else{const l=document.querySelector('.MessageList');if(l)l.scrollTop=l.scrollHeight}
  await sleep(1500);
  if(!b&&i>0)return;
 }
}
async function waitChange(prev,ms=3500){const n=Math.ceil(ms/200);for(let i=0;i<n;i++){await sleep(200);const ids=domIds();if(ids.length&&Math.min(...ids)<prev)return true}return false}
async function sweepUp(exp){
 const L=document.querySelector('.MessageList');if(!L)return;
 let stable=0,lastMin=Infinity;
 while(!S.stop){
  collect();
  if(exp){for(const el of[...document.querySelectorAll('.Message')]){if(S.stop)break;const r=map.get(+el.dataset.messageId);if(r)await harvest(el,r)}}
  const ids=domIds(),mn=ids.length?Math.min(...ids):0;
  S.pos=mn;
  if(mn===1)break;
  if(mn>0&&mn<lastMin){stable=0;lastMin=mn}else stable++;
  if(stable>=8||(stable>=3&&L.scrollTop===0&&!document.querySelector('.MessageList .Loading,.MessageList .Spinner')))break;
  // har gal yuqoriga; tiqilib qolsa — pastga biroz va yana yuqoriga (uzilib qolmasligi uchun)
  if(stable>=2){L.scrollTop=Math.min(L.scrollHeight,L.scrollTop+400);await sleep(500)}
  L.scrollTop=0;
  await waitChange(mn||Infinity,stable>=2?5000:3500);
 }
 collect();
}
async function scan(exp){
 if(S.scanning)return;
 S.scanning=true;S.stop=false;S.pick=false;S.cur='';map.clear();
 try{
  S.phase="переход к последним сообщениям";await goBottom();
  S.phase=exp?"загрузка вверх по чату":"сканирование вверх по чату";
  await sweepUp(exp);
  S.phase='';
  if(exp)await finishZip();
  else setStatus((S.stop?"Остановлено":'Готово')+` · сообщений: ${map.size}`);
 }catch(e){S.phase='';setStatus('Ошибка: '+e.message)}
 finally{S.scanning=false;S.phase=''}
}

// ---------- json / zip ----------
function ranges(ids){const o=[];let s=null,p=null;for(const i of ids){if(s===null){s=p=i}else if(i===p+1){p=i}else{o.push([s,p]);s=p=i}}if(s!==null)o.push([s,p]);return o}
function buildJSON(){
 const ids=[...map.keys()].sort((a,b)=>a-b);
 const first=ids[0]||0,last=ids[ids.length-1]||0;
 const present=ranges(ids),missing=[];
 for(let i=1;i<present.length;i++)missing.push([present[i-1][1]+1,present[i][0]-1]);
 const dayMap=new Map();
 for(const id of ids){const d=map.get(id).date||'?';if(!dayMap.has(d))dayMap.set(d,[]);dayMap.get(d).push(id)}
 const days=[...dayMap].map(([date,l])=>({date,first_id:l[0],last_id:l[l.length-1],count:l.length,ids:l}));
 const chat=(document.querySelector('.MiddleHeader .ChatInfo .fullName,.MiddleHeader .ChatInfo .title,.ChatInfo .title')?.textContent||'').trim();
 return{meta:{chat:chat,url_hash:location.hash,total_messages:ids.length,first_id:first,last_id:last,first_date:ids.length?map.get(first).date:'',last_date:ids.length?map.get(last).date:'',days_covered:days.length,present_id_ranges:present,missing_id_ranges:missing,complete_to_start:first===1||first<=1,exported_at:new Date().toISOString()},
  days,
  messages:ids.map(id=>{const r=map.get(id);return{id,type:r.type,date:r.date,time:r.time,time_title:r.timeTitle||'',sender:r.sender,text:r.text,links:r.links,has:Object.keys(r.need),saved_files:r.blobs.map(b=>b.name)}})};
}
async function finishZip(){
 setStatus('Сборка ZIP…');
 const enc=new TextEncoder(),E=[];
 const add=(n,d)=>E.push({name:n,data:typeof d==='string'?enc.encode(d):d});
 const j=buildJSON();
 add('messages.json',JSON.stringify(j,null,1));
 add('days_and_ids.json',JSON.stringify({meta:j.meta,days:j.days},null,1));
 let all='';
 for(const id of[...map.keys()].sort((a,b)=>a-b)){
  const r=map.get(id);
  if(S.sel.text&&r.text){add(`messages/${id}/text.txt`,r.text);all+=`[${id}] ${r.date} ${r.time} ${r.sender}\n${r.text}\n\n`}
  if(S.sel.links&&r.links.length)add(`messages/${id}/links.txt`,r.links.join('\n'));
  for(const b of r.blobs)add(`messages/${id}/${b.name}`,b.bytes);
 }
 add('all_text.txt',all);
 const inc=[];for(const r of map.values())for(const k in r.need)if(S.sel[k]&&gotCount(r,k)<r.need[k])inc.push({id:r.id,kind:k,missing:r.need[k]-gotCount(r,k)});
 add('report.json',JSON.stringify({incomplete:inc,count:inc.length},null,1));
 const blob=window.__tgxZip(E);
 const n=j.meta.total_messages;
 save(blob,`telegram_${safe(location.hash.replace('#',''))}_${j.meta.first_id}-${j.meta.last_id}.zip`);
 setStatus(`ZIP сохранён: ${n} сообщ., ${(blob.size/1048576).toFixed(1)} МБ, не загружено: ${inc.length}`);
}
function saveJSON(){const j=buildJSON();save(new Blob([JSON.stringify(j)],{type:'application/json'}),`telegram_${safe(location.hash.replace('#',''))}_${j.meta.first_id}-${j.meta.last_id}.json`);setStatus(`JSON сохранён: ${j.meta.total_messages} сообщ.`)}

// ---------- pick mode ----------
async function pickEl(t,el){
 const id=+el.dataset.messageId;collect();const r=map.get(id);if(!r)return;
 try{
  setStatus(`#${id}: загрузка…`);
  let k='text';
  if(t.closest('.Audio'))k='audio';else if(t.closest('.File'))k='file';
  else if(t.closest('.RoundVideo,video,.media-inner'))k=r.need.video?'video':'photo';
  if(k==='text'){save(new Blob([r.text+(r.links.length?'\n\n'+r.links.join('\n'):'')],{type:'text/plain'}),`${id}_text.txt`);setStatus(`#${id}: текст сохранён`);return}
  const its=items(el,k);
  let root=its[0];
  for(const c of its)if(c.contains(t)){root=c;break}
  if(!root){setStatus(`#${id}: не найдено (${k})`);return}
  const x=await GET[k](root);
  if(!x){setStatus(`#${id}: не удалось загрузить (${k})`);return}
  const name=k==='file'?`${id}_${safe(x.name)}`:k==='audio'?`${id}_${safe(x.title||'audio')}.${x.ext}`.replace(/\.(\w+)\.\1$/,'.$1'):`${id}_${k}.${x.ext}`;
  save(new Blob([x.bytes],{type:x.type}),name);setStatus(`#${id}: сохранено (${k})`);
 }catch(e){setStatus(`#${id}: ошибка ${e.message}`)}
}

// ---------- UI ----------
const host=document.createElement('div');host.id='tgx-ext-host';
const sr=host.attachShadow({mode:'open'});
sr.innerHTML=`<style>
*{box-sizing:border-box;font-family:system-ui,Segoe UI,Roboto,sans-serif}
.fab{display:flex;align-items:center;justify-content:center;padding:0;position:fixed;top:88px;right:12px;width:40px;height:40px;border-radius:50%;border:0;background:#3390ec;color:#fff;font-size:18px;cursor:pointer;z-index:2147483000;box-shadow:0 2px 8px #0008}
.fab.pk{background:#e5484d}
.panel{display:none;position:fixed;top:132px;right:12px;width:320px;max-height:calc(100vh - 150px);overflow:auto;background:#212121;color:#eee;border-radius:12px;padding:14px;z-index:2147483000;box-shadow:0 4px 20px #000a;font-size:13px}
.panel.open{display:block}
h3{margin:0 0 10px;font-size:15px}
.status{background:#2b2b2b;border-radius:8px;padding:8px 10px;margin:8px 0;font-size:12px;word-break:break-word}
.bar{height:3px;background:#333;border-radius:2px;overflow:hidden;margin-bottom:10px}.bar i{display:block;height:100%;width:0;background:#3390ec;transition:width .35s}
.r{display:flex;gap:8px;margin-bottom:8px}
button.b{flex:1;padding:9px;border:0;border-radius:8px;background:#3390ec;color:#fff;cursor:pointer;font-size:13px}
button.b.gray{background:#3a3a3a}button.b.red{background:#7a2b2b}button.b:disabled{opacity:.45;cursor:default}
.row{display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid #2f2f2f}
.x{background:#262626;border-radius:10px;padding:10px;margin-bottom:8px;display:none}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}
.chip{padding:4px 10px;border-radius:14px;background:#333;color:#aaa;cursor:pointer;font-size:12px;user-select:none;border:1px solid transparent}
.chip.on{background:#1e3a5f;color:#cfe3ff;border-color:#3390ec}
select{width:100%;background:#333;color:#eee;border:1px solid #444;border-radius:8px;padding:7px;margin:4px 0 10px}
.l{color:#9aa;font-size:11.5px}
</style>
<button class="fab" id="fab" title="TG Export"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="M7 11l5 5 5-5"/><path d="M4 20h16"/></svg></button>
<div class="panel open" id="panel">
<h3>TG Export</h3>
<div class="status" id="st">Готово</div><div class="bar"><i id="bi"></i></div>
<div class="r"><button class="b" id="go">▶ Сканировать</button><button class="b red" id="stop" disabled>■ Остановить</button></div>
<div class="r"><button class="b" id="exp">⇩ Экспорт</button><button class="b gray" id="pick">Выбор блоков</button></div>
<div class="r"><button class="b gray" id="json">Скачать JSON</button></div>
<div id="rows"></div></div>`;
document.documentElement.appendChild(host);
const $=id=>sr.getElementById(id);
const frame=document.createElement('div');frame.style.cssText='position:fixed;inset:0;border:5px solid #e5484d;pointer-events:none;z-index:2147482999;display:none';document.documentElement.appendChild(frame);
$('fab').onclick=()=>{if(S.pick){S.pick=false;return}$('panel').classList.toggle('open')};
$('go').onclick=()=>scan(false);
$('stop').onclick=()=>{S.stop=true;setStatus("Останавливаю…")};
$('exp').onclick=()=>{for(const k in S.sel)S.sel[k]=true;scan(true)};
$('pick').onclick=()=>{$('panel').classList.remove('open');S.pick=true};
$('json').onclick=saveJSON;
window.addEventListener('tgx-toggle',()=>{if(S.pick){S.pick=false;return}$('panel').classList.toggle('open')});
document.addEventListener('click',e=>{
 if(!S.pick||S.scanning||!e.isTrusted||e.composedPath().includes(host))return;
 const el=e.target.closest&&e.target.closest('.Message');if(!el)return;
 e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();pickEl(e.target,el);
},true);
const fmt=n=>String(n).replace(/\B(?=(\d{3})+(?!\d))/g,' ');
let last=-1;
setInterval(()=>{
 frame.style.display=S.pick?'block':'none';$('fab').classList.toggle('pk',S.pick);
 $('go').disabled=S.scanning;$('exp').disabled=S.scanning;$('pick').disabled=S.scanning;$('stop').disabled=!S.scanning;
 $('st').textContent=S.scanning&&S.phase?`${S.phase} · id ${S.pos||'-'} · собрано ${map.size}${S.cur?' · '+S.cur:''}`:S.pick?"Режим выбора: нажмите на блок (выход — кнопка справа вверху)":S.status;
 if(S.scanning){const ids=domIds(),L=Math.max(0,...map.keys());const p=ids.length&&L>1?Math.max(0,Math.min(1,(L-Math.min(...ids))/(L-1))):0;$('bi').style.width=(p*100).toFixed(1)+'%'}
 if(map.size!==last||S.scanning){last=map.size;
  let m=0,l=0,ph=0,vd=0,fl=0,au=0;const u=new Set();
  for(const r of map.values()){if(r.type!=='message')continue;m++;l+=r.links.length;if(r.need.photo)ph++;if(r.need.video)vd++;if(r.need.file)fl++;if(r.need.audio)au++;if(r.sender)u.add(r.sender)}
  const row=(a,b)=>`<div class="row"><span>${a}</span><b>${fmt(b)}</b></div>`;
  $('rows').innerHTML=row('Сообщения',m)+row('Ссылки',l)+row('Фото',ph)+row('Видео',vd)+row('Файлы',fl)+row('Аудио',au)+row('Отправители',u.size);
 }
},500);
})();
