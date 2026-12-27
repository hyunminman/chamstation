'use strict';
const $=id=>document.getElementById(id);
const {names,stairs,signs,groups,links}=typeof DATA==='undefined'?{}:DATA;
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const idx=d=>4*(Math.floor(d/10)-1)+d%10-1;
const fmt=d=>Math.floor(d/10)+'-'+d%10;
const doors=Array.from({length:40},(_,i)=>10*(Math.floor(i/4)+1)+1+i%4);
function near(d,s){
 const gap=Math.min(...stairs[s].map(x=>Math.abs(idx(x)-idx(d))));
 return {gap,at:stairs[s].filter(x=>Math.abs(idx(x)-idx(d))===gap).map(fmt).join(' · ')};
}
function rank(items){
 const total=items.reduce((n,p)=>n+p.count,0);
 return doors.map(d=>{
  const gaps=stairs.slice(1).map((_,i)=>near(d,i+1).gap);
  let sum=0,worst=0;
  for(const p of items){
   const g=gaps.slice(0,p.end);
   worst+=p.count*Math.max(...g);
   sum+=p.count*g.reduce((a,b)=>a+b,0);
  }
  return {d,gaps,sum,worst,avg:(worst/total).toFixed(2)};
 }).sort((a,b)=>a.worst-b.worst||a.sum-b.sum||a.d-b.d);
}
const key=document.body.dataset.key;
const all=(groups||[]).flatMap(q=>[q.slug,...q.items.map(p=>p.id)]);
let group,place,items,ranking,best,other,end,phase='on',timer;
const direct=location.protocol==='file:'||!!document.body.dataset.preview;
const short=n=>esc(n.split(' (')[0]);
const lineArt=`<svg class="sky" viewBox="0 0 188 150" fill="none" aria-hidden="true">
<g stroke="#5b9792" stroke-width="1.25"><path d="M1 119h184M15 119V81h15v38m-6-40V61h14v52m2-17V71h18v42m72 0V50h9v65m5-2V67h11v45m17 0V93h10v26M134 44v-6m-93 5h15m-8-7v14M17 25h7m-3-4v8M168 16h8m-4-4v8"/>
<path d="M144 114Q148 42 156 8Q167 54 168 113ZM156 8l1 95M144 95l21-29m-18 3 19 25"/></g>
<circle cx="106" cy="40" r="34" fill="#dbf77a"/>
<path d="M35 148l35-40h45l38 40" stroke="#b7ded2" stroke-width="3"/><path d="M47 148l31-40h30l32 40M54 137h79m-68-11h58" stroke="#5b9792" stroke-width="3"/>
<g stroke="#092f2e" stroke-width="3" stroke-linejoin="round"><rect x="52" y="33" width="82" height="91" rx="17" fill="#fffcf1"/><path fill="#24be87" d="M52 88h82v17H52z"/>
<rect x="59" y="49" width="68" height="35" rx="6" fill="#144844"/><path d="M93 49v35M84 42h18"/><path d="M65 77l19-22m-10 24 13-15m14 13 19-22" stroke="#50827c"/><path d="M68 123v5h50v-5" fill="#092f2e"/><circle cx="68" cy="97" r="5" fill="#fffadb"/><circle cx="118" cy="97" r="5" fill="#fffadb"/></g><circle cx="93" cy="98" r="9" fill="#092f2e"/><text x="93" y="103" font-family="Arial" font-size="14" font-weight="bold" text-anchor="middle" fill="white">2</text><path stroke="#b1c3bc" stroke-width="3" d="M74 114h38"/></svg>`;
let fixed=0;
// 목적지 후보를 가중평균한 결과와, 승객이 역별로 확인할 수 있는 별도 지표.
function coverage(row,last){
 const gaps=row.gaps.slice(0,last);
 const close=gaps.filter(n=>n<=1).length;
 const exceptions=gaps.map((g,i)=>g>1?names[i+1]+' '+g+'문':'').filter(Boolean);
 const count=ranking.filter(v=>v.gaps.slice(0,last).filter(n=>n<=1).length>=close).length;
 return {close,exceptions,count,gaps};
}
function footprint(row,last){
 const {close,exceptions,count,gaps}=coverage(row,last);
 const only=count===1?'40개 문 중 유일':'역별 확인';
 const summary=close+'곳 / '+last+'개 역';
 return '<div class="footprint"><div><b>'+only+'</b> 계단 쪽 문과 한 문 이내 · '+summary+'</div><div class="dots">'+gaps.map((n,i)=>'<span class="'+(n>1?'miss':'')+'"><i>'+n+'</i>'+names[i+1]+'</span>').join('')+'</div><small>숫자는 문 간격'+(exceptions.length?' · '+exceptions.join(' / '):' · 전 구간 한 문 이내')+'</small></div>';
}
function ticketInfo(){
 const countAt=i=>group.items.filter(p=>p.end===i).reduce((n,p)=>n+p.count,0);
 const stops=names.map((n,i)=>i).filter(countAt);
 const scoped=place?place.end:fixed;
 $('pickers').innerHTML=stops.length<2?'':[0,...stops].map(i=>'<button data-final="'+i+'" aria-pressed="'+(scoped===i)+'">'+(i?names[i]+'역':'아직 미정')+'</button>').join('');
 const single=i=>rank([{end:i,count:1}])[0];
 const main=stops.reduce((a,b)=>countAt(a)>=countAt(b)?a:b);
 const solo=single(main);
 const together=rank(group.items);
 const combined=together[0];
 const shift=Math.abs(idx(solo.d)-idx(combined.d));
 const scope=items.reduce((m,p)=>{m[p.end]=(m[p.end]||0)+p.count;return m},{});
 const tag=Object.entries(scope).map(([i,c])=>names[i]+' '+c+'건').join(' · ');
 const line=Array.from({length:10},(_,i)=>'<span class="'+(i+1===Math.floor(best.d/10)?'at':'')+'">'+(i+1)+'</span>').join('');
 const cars=Math.floor(best.d/10);
 $('ticket').innerHTML='<div class="pass"><div class="between"><div><small>강남역 추천 · '+(limit?limit+'문 이내':'평균 우선')+'</small><b>'+fmt(best.d)+'</b><em>'+cars+'호차 '+best.d%10+'번 문</em></div>'+lineArt+'</div><div class="train" aria-label="추천 호차">'+line+'</div></div>'+footprint(best,end)+'<small>AI 언급 '+tag+'<br>출처: '+source(group)+'</small>';
 // 단독 추천 문도 동일한 전체 후보와 가중치로 다시 평가한다.
 const a=combined,b=together.find(row=>row.d===solo.d);
 other=solo.d!==best.d?solo.d:combined.d!==best.d?combined.d:ranking.find(r=>r.d!==best.d&&Math.abs(idx(r.d)-idx(best.d))===1).d;
 const twist=$('twist');
 twist.hidden=!shift;
 if(!shift){twist.innerHTML='';return}
 const total=group.items.reduce((n,p)=>n+p.count,0);
 const rest=total-countAt(main);
 const formula=r=>stops.map(i=>countAt(i)+'×'+Math.max(...r.gaps.slice(0,i))).join(' + ');
 const to=stops.find(i=>i!==main);
 const model=n=>rank([{end:main,count:total-n},{end:to,count:n}].filter(p=>p.count))[0];
 const stages=[];
 if(stops.length===2&&total<=200){
  for(let n=0;n<=total;n++){
   const d=model(n).d;
   if(stages.length&&stages.at(-1).d===d)stages.at(-1).last=n;
   else stages.push({d,first:n,last:n});
  }
 }
 const cuts=stages.map(t=>'<button data-weight="'+t.first+'"><span>'+names[to]+' '+t.first+(t.last>t.first?'~'+t.last:'')+'</span><b>'+fmt(t.d)+'</b></button>').join('');
 const marker=r=>'<span style="left:'+((idx(r.d)+.5)*2.5)+'%">'+fmt(r.d)+'</span>';
 const trade=a.gaps.map((g,i)=>({id:i+1,x:b.gaps[i],y:g})).slice(0,Math.max(...stops)).sort((x,y)=>(y.x-y.y)-(x.x-x.y));
 const win=trade[0],loss=trade.at(-1);
 const why='역별로는 차이가 있어요.<br><b>'+names[win.id]+'역 '+win.x+' → '+win.y+'문</b> · '+names[loss.id]+'역 '+loss.x+' → '+loss.y+'문';
 const even=rank(stops.map(end=>({end,count:1})));
 const tie=even[0].worst===even[1].worst;
 const baseline=stops.length===2?'<div class="baseline"><div>두 역을 반반으로 가정 <b>'+fmt(even[0].d)+'</b></div><div>AI 언급 '+countAt(main)+' 대 '+countAt(to)+' 반영 <b>'+fmt(combined.d)+'</b></div>'+(tie?'<small>반반일 때는 최대 간격의 평균이 같은 문 중 역별 간격 합계가 작은 쪽을 먼저 골라요.</small>':'')+'</div>':'';
 const proof=stops.map(i=>{const u=Math.max(...b.gaps.slice(0,i)),v=Math.max(...a.gaps.slice(0,i));return '<div><span>'+names[i]+'까지</span><b>최대 '+u+'문 → '+v+'문</b></div>'}).join('');
 const compareLine=r=>'<div class="sumrow"><b>'+fmt(r.d)+'</b><span>('+formula(r)+') ÷ '+total+'</span><strong>'+r.avg+'</strong></div>';
 twist.innerHTML='<div class="stamp">미정일 때 · 40개 문 비교</div><h2>'+names[to]+'도 후보에 넣으면<br>추천 위치가 <mark>'+shift+'문</mark> 달라져요</h2>'+
 '<div class="scale" aria-label="40개 문에서 두 추천 위치">'+marker(b)+marker(a)+'</div>'+
 '<p>'+names[main]+'역만 보면 '+fmt(b.d)+'. '+stops.map(i=>names[i]+' '+countAt(i)+'건').join(', ')+'을 함께 반영하면 '+fmt(a.d)+'예요.</p>'+
 baseline+'<div class="proof">'+proof+'</div><p>'+why+'</p><div class="math">'+compareLine(b)+compareLine(a)+'</div>'+
 '<small>경로마다 계단 쪽 문과 가장 많이 벌어지는 간격을 구한 뒤, AI 언급 수로 가중평균했어요. 작을수록 유리해요.<br>출처: '+source(group)+'</small><button id="tryOne">비중을 바꿔 보기 ↓</button><div id="sim" hidden></div>';
 if(stops.length!==2||to<main){$('tryOne').remove();return}
 $('tryOne').textContent=names[to]+' 비중을 바꿔 보기 ↓';
 if(stages.length>=3&&stages[1].first===1&&stages[1].d===combined.d){
  $('tryOne').insertAdjacentHTML('beforebegin','<p class="one"><b>단 1건이라도?</b> 총 '+total+'건 중 '+names[to]+'이 1건이어도 '+fmt(combined.d)+'예요. '+stages[2].first+'건부터는 '+fmt(stages[2].d)+'로 바뀌어요. <small>비중을 바꾼 가정 실험</small></p>');
 }
 $('tryOne').onclick=()=>{
  const panel=$('sim');panel.hidden=!panel.hidden;$('tryOne').setAttribute('aria-expanded',!panel.hidden);
  $('tryOne').textContent=panel.hidden?names[to]+' 비중을 바꿔 보기 ↓':'가정 실험 접기 ↑';
  if(panel.hidden)return;
  panel.innerHTML='<label for="ratio">총 '+total+'건 중 '+names[to]+'이 몇 건이라면?</label><div class="cuts">'+cuts+'</div><input id="ratio" type="range" min="0" max="'+total+'" value="'+rest+'"><div id="simText" aria-live="polite"></div><div class="mini"><button data-weight="0">'+names[main]+'만</button><button data-weight="'+rest+'">원래 비중</button><button data-weight="'+total+'">'+names[to]+'만</button></div><small>위 탑승표와 실제 AI 언급 수는 바뀌지 않아요.</small>';
  const simulate=()=>{
   const v=+$('ratio').value;
   const r=model(v);
   panel.querySelectorAll('.cuts button').forEach((el,i)=>el.setAttribute('aria-pressed',v>=stages[i].first&&v<=stages[i].last));
   $('simText').innerHTML='<b>'+names[main]+' '+(total-v)+' 대 '+names[to]+' '+v+' → '+fmt(r.d)+'</b><br>가중평균 '+r.avg+'문 간격';
  };
  $('ratio').oninput=simulate;
  panel.querySelectorAll('button').forEach(el=>el.onclick=()=>{$('ratio').value=el.dataset.weight;simulate()});simulate()
 };
}
// 두 구간의 도보 값은 역과 문별로 기기에만 저장한다.
const localKey='cham-trip-v3';
const myDoor=()=>10*(+$('car').value)+Number($('door').value);
const validSec=v=>Number.isInteger(v)&&v>=0&&v<=1800;
function daily(){
 let data={};
 try{data=JSON.parse(localStorage.getItem(localKey))||{}}catch{}
 const pin=data.pin;
 const walk={};
 for(const [k,v] of Object.entries(data.walk||{})){
  if(/^[123]-(?:0|\d{2,3})$/.test(k)&&(k.endsWith('-0')||doors.includes(+k.split('-')[1]))&&validSec(v))walk[k]=v;
 }
 return {pin:pin&&doors.includes(pin.d)&&Number.isInteger(pin.s)&&names[pin.s]?pin:null,walk}
}
function keep(data){
 try{localStorage.setItem(localKey,JSON.stringify(data));quick();return true}
 catch{note('이 브라우저에서는 기록을 저장할 수 없어요.');return false}
}
function savedStation(){
 try{const n=localStorage.getItem('cham-stop-v4');return n!==null&&/^[0-6]$/.test(n)?+n:-1}catch{return -1}
}
function markStation(){
 const s=savedStation();
 $('quickPin').innerHTML=s<0?'':'<button data-quick="'+s+'">★ 자주 내리는 '+names[s]+'역 화장실 →</button>';
 $('quickPin').hidden=s<0||!$('live').hidden;
}
function quick(){
 markStation();
 const {pin,walk}=daily();
 $('saved').textContent='내 기록'+(saved()||pin||Object.keys(walk).length?' •':'');
 $('again').hidden=!pin||!$('live').hidden;
 $('again').innerHTML=pin?'<button id="commute">내 출근길  ·  '+names[pin.s]+'역 '+fmt(pin.d)+'에서 바로 보기 →</button>':'';
}
function openCommute(){
 const pin=daily().pin;if(!pin)return;
 known=true;select(groups[0].slug,0,0);setDoor(pin.d);$('stop').value=pin.s;mode(true);
 const w=daily().walk;
 $('clock').open=(pin.s===1||pin.s===2)&&validSec(w[pin.s+'-'+pin.d])&&validSec(w[(pin.s+1)+'-'+pin.d]);
}
function stationPicker(s,d){
 $('stationLine').innerHTML=names.map((n,i)=>'<button data-station="'+i+'" aria-pressed="'+(s===i)+'">'+n+'</button>').join('');
 const pin=daily().pin,active=pin?.s===s&&pin?.d===d;
 $('pin').textContent=active?'내 출근길 저장됨 · 해제':names[s]+'역 '+fmt(d)+' 출근길로 저장';
 $('pin').onclick=()=>{
  known=true;const data=daily();data.pin=active?null:{s,d};
  if(keep(data)){arrival();note(active?'출근길을 지웠어요.':'다음에 첫 화면에서 바로 열 수 있어요.')}
 };
}
function loadWalk(){
 const i=+$('pair').value, d=known?myDoor():0,record=daily().walk;
 $('firstWalk').textContent=names[i]+' 도보 (초)';
 $('lastWalk').textContent=names[i+1]+' 도보 (초)';
 const w=[record[i+'-'+d],record[(i+1)+'-'+d]];
 $('walk1').value=w[0]??90;$('walk2').value=w[1]??60;
 $('personal').innerHTML='<small>'+(d?fmt(d)+' 기준':'문 미지정')+' · '+w.map((v,j)=>names[i+j]+' '+(v==null?'예시':'내 기록 '+v+'초')).join(' / ')+'</small><button id="rememberWalk">두 역 도보 시간 저장</button>';
 $('rememberWalk').onclick=()=>{
  const data=daily();
  if(['walk1','walk2'].some(id=>!$(id).value||!validSec(+$(id).value))){trial();note('0~1800초 사이의 정수로 입력하세요.');return}
  data.walk[i+'-'+d]=+$('walk1').value;data.walk[(i+1)+'-'+d]=+$('walk2').value;
  if(keep(data)){loadWalk();note('이 문에서 두 역의 도보 시간을 기억할게요.')}
 };
 trial();
}
function recordList(){
 const {pin,walk}=daily();
 const records=Object.entries(walk);
 const mine=$('my');
 mine.insertAdjacentHTML('beforeend','<h3>내 출근길과 도보 시간</h3>'+(pin?'<button id="backToPin">'+names[pin.s]+'역 '+fmt(pin.d)+' 바로 열기 →</button>':'<p>지금 급해요에서 자주 타는 역과 문을 저장해 보세요.</p>')+
 records.map(([k,v])=>{const [i,d]=k.split('-');return '<p>'+names[i]+'역 · '+(+d?fmt(+d):'문 미지정')+' 도보 '+v+'초</p>'}).join('')+'<small>직접 입력한 값만 이 기기에 보관해요. 공유 링크에 포함되지 않아요.</small>'+(pin||records.length?'<br><button id="delCommute">출근길과 도보 기록 지우기</button>':''));
 if(savedStation()>=0){
  mine.insertAdjacentHTML('beforeend','<button id="clearStar">'+names[savedStation()]+'역 즐겨찾기 삭제</button>');
  $('clearStar').onclick=()=>{localStorage.removeItem('cham-stop-v4');$('my').hidden=true;markStation();if(!$('live').hidden)arrival()};
 }
 if(pin)$('backToPin').onclick=openCommute;
 if($('delCommute'))$('delCommute').onclick=()=>{
  if(!keep({}))return;
  mine.hidden=true;arrival();note('출근길과 도보 기록을 지웠어요.')
 }
}
function note(msg){clearTimeout(timer);$('toast').textContent=msg;timer=setTimeout(()=>$('toast').textContent='',3600)}
function source(q){return '<a target="_blank" rel="noopener" href="'+q.src+'">GenRank.com · '+esc(q.week)+' 주 ↗</a>'}
function map(q,label){return '<a class="btn" rel="noopener" target="_blank" href="https://map.naver.com/p/search/'+encodeURIComponent(q)+'">'+esc(label)+' ↗</a>'}
function option(k,v){return '<option value="'+k+'">'+esc(v)+'</option>'}
// 선택한 기기 탭의 하차 기록만 임시 보관한다. 시간을 채택할 때만 영구 저장한다.
const timingKey='cham-elapsed-v4';
let walkStart=null,beat=0;
function cancelWalk(){
 clearInterval(beat);walkStart=null;
 try{sessionStorage.removeItem(timingKey)}catch{}
 $('timer').hidden=true;
}
function keepTemp(){
 try{sessionStorage.setItem(timingKey,JSON.stringify(walkStart))}catch{}
}
function startWalk(){
 const s=+$('stop').value;
 if(s<1||s>3)return;
 walkStart={s,d:known?myDoor():0,start:Date.now(),sec:null};
 keepTemp();showWalk();
}
function recoverWalk(){
 try{
  const w=JSON.parse(sessionStorage.getItem(timingKey));
  if(!w||![1,2,3].includes(w.s)||!(w.d===0||doors.includes(w.d))||!Number.isFinite(w.start)||w.start>Date.now()||Date.now()-w.start>1800000||!(w.sec===null||validSec(w.sec)))return;
  walkStart=w;showWalk()
 }catch{}
}
function showWalk(){
 clearInterval(beat);
 const box=$('timer'),w=walkStart;
 if(!w){box.hidden=true;return}
 box.hidden=false;
 const label=names[w.s]+'역 '+(w.d?fmt(w.d):'문 미지정');
 box.innerHTML='<small>'+label+' · 내 도보 시간</small><b id="elapsed"></b>'+
 (w.sec===null?'<span>화장실 입구에 도착하면 멈추세요.</span><button id="endWalk">입구 도착 · 측정 끝</button>':'<span>이 역과 문에 저장한 도보 시간을 바꿔요.</span><button id="applyWalk">이 시간으로 저장</button>')+
 '<button id="cancelWalk">버리기</button>';
 $('cancelWalk').onclick=cancelWalk;
 function tick(){
  const n=w.sec??Math.floor((Date.now()-w.start)/1000);
  if(!validSec(n)){
   cancelWalk();note('측정 범위 30분을 벗어나 기록하지 않았어요.');return
  }
  $('elapsed').textContent=Math.floor(n/60)+'분'+String(n%60).padStart(2,'0')+'초';
 }
 if(w.sec===null){
  beat=setInterval(tick,500);
  $('endWalk').onclick=()=>{w.sec=Math.floor((Date.now()-w.start)/1000);keepTemp();showWalk()}
 }else{
  $('applyWalk').onclick=()=>{
   if(!validSec(w.sec)||!w.sec){note('1초 이상 측정해 주세요.');return}
   const data=daily();data.walk[w.s+'-'+w.d]=w.sec;
   if(keep(data)){cancelWalk();loadWalk();note(label+' 도보 '+w.sec+'초 저장 완료')}
  }
 }
 tick()
}
function tellFriend(s){
 const tail=place?('목적지는 '+place.name.split(' (')[0]+' 그대로야.'):(fixed?'우리 '+names[fixed]+'역에서 만나자.':'');
 const msg='나 '+names[s]+'역에서 잠깐 내릴게. '+(s<6&&(!(place||fixed)||s<end)?'다시 타면 연락할게. ':'')+tail;
 shareText(msg.trim(),'');
}
async function shareText(text,url){
 try{
  if(navigator.share)await navigator.share(url?{text,url}:{text});
  else{await navigator.clipboard.writeText(text+(url?' '+url:''));note('문구를 복사했어요.')}
 }catch(e){if(e.name!=='AbortError')prompt('아래 내용을 복사하세요.',text+(url?' '+url:''))}
}
// 각 목적지에 닿기 전 모든 역이 사용자의 문 간격 조건을 만족해야 한다.
let limit=0,known=false;
const sumHits=list=>list.reduce((n,p)=>n+p.count,0);
function fitFor(rows,list,k){
 return rows.map(row=>{
  const ok=list.filter(p=>Math.max(...row.gaps.slice(0,p.end))<=k);
  return {row,ok,hits:sumHits(ok)};
 }).sort((a,b)=>b.hits-a.hits||a.row.worst-b.row.worst||a.row.sum-b.row.sum||a.row.d-b.row.d)
}
function proofOfChoice(){
 const focus=limit||2;
 const counts=fitFor(ranking,items,focus),total=sumHits(items);
 const opt=counts[0],actual=counts.find(x=>x.row.d===best.d);
 const full=counts.filter(x=>x.hits===total);
 const base=ranking[0],same=opt.row.d===base.d;
 const baseHit=counts.find(x=>x.row.d===base.d);
 const missing=items.filter(p=>!actual.ok.includes(p));
 const hasAll=full.length>0;
 const frontier=Math.min(...ranking.map(r=>Math.max(...r.gaps.slice(0,end))));
 const distance=Math.abs(idx(base.d)-idx(opt.row.d));
 const priority=limit?('최대 '+limit+'문 기준'):'평균 우선';
 const fact=hasAll&&full.length===1?'40개 문 중 '+fmt(full[0].row.d)+'만 전부 충족':hasAll?'40개 중 '+full.length+'개가 조건 충족':'모든 후보를 남기려면 최소 '+frontier+'문';
 const msg=!same&&hasAll?fmt(base.d)+'에서 '+(distance===1?'바로 옆':distance+'문 옆')+' '+fmt(opt.row.d)+'로 바꾸면':hasAll?fmt(opt.row.d)+'에서 어디에 내리든':fmt(opt.row.d)+'에서도 남는 후보는';
 const change=!same&&hasAll?'조건에 맞는 언급 '+baseHit.hits+' → '+opt.hits+'건':hasAll?'최대 '+Math.max(...opt.row.gaps.slice(0,end))+'문 이내':opt.hits+'건 / '+total+'건';
 const summary=hasAll?'모든 후보의 경유역에서 계단 쪽 문과 '+focus+'문 이내':'모든 후보의 경유역에서 이 조건을 만족하는 문은 없어요.';
 const at=names[base.gaps.slice(0,end).findIndex(n=>n>focus)+1];
 const gain=opt.ok.filter(p=>!baseHit.ok.includes(p));
 const summaryGain=gain.length&&hasAll?at+'역에서 계단까지 '+base.gaps[names.indexOf(at)-1]+'문 차이가 '+opt.row.gaps[names.indexOf(at)-1]+'문으로 줄어요. '+names[gain[0].end]+' 방면까지 포함돼요.':summary;
 const groupByStation=[...new Set(items.map(p=>p.end))].sort((a,b)=>a-b);
 const bars=groupByStation.map(s=>{
  const segment=items.filter(p=>p.end===s),included=actual.ok.includes(segment[0]);
  const maxGap=Math.max(...best.gaps.slice(0,s));
  return '<div class="branch '+(included?'':'cut')+'"><span>'+names[s]+'까지</span><b>'+sumHits(segment)+'건</b><em>최대 '+maxGap+'문 · '+(included?'충족':'초과')+'</em></div>'
 }).join('');
 const stationList=items.map(p=>'<li><button data-go="'+p.id+'">'+short(p.name)+' · '+names[p.end]+' ↗</button><small>'+p.count+'건 · '+(actual.ok.includes(p)?'조건 충족':'간격 초과')+' · '+source(group)+'</small></li>').join('');
 const tiles=doors.map(d=>{
  const a=counts.find(v=>v.row.d===d);
  return '<span class="'+(d===best.d?'selected ':'')+(a.hits===total?'all':a.hits?'some':'none')+'" title="'+fmt(d)+' · '+a.hits+'건">'+a.hits+'</span>'
 }).join('');
 const toggle=limit?'<button data-rule="0">평균 기준으로 돌아가기</button>':!same?'<button class="primary" data-rule="'+focus+'">'+fmt(opt.row.d)+' 탑승표로 바꾸기 ↑</button>':'';
 $('proof').innerHTML='<div class="stamp">'+esc(group.label)+' · '+focus+'문 이내 실험</div><h2>'+msg+'<br><mark>'+change+'</mark></h2><p>'+summaryGain+'</p>'+
 '<div class="case"><strong>'+fact+'</strong><div class="cells" role="img" aria-label="호차별 4개의 문에서 조건에 맞는 AI 언급 건수">'+tiles+'</div><div class="carLabels">'+Array.from({length:10},(_,i)=>'<span>'+(i+1)+'</span>').join('')+'</div><small>한 열에 한 호차 · 위부터 1~4번 문<br>숫자는 조건에 맞는 AI 언급 수 · 테두리는 내 문</small></div>'+
 '<b>'+fmt(best.d)+' 탑승표 · '+priority+'</b>'+bars+
 '<small>각 목적지까지 모든 역에서 '+focus+'문 이내인 경로에 해당하는 AI 언급을 더했어요. 한 장소가 여러 번 언급될 수 있어요. 방문 확률이나 도보 시간은 아니에요.<br>출처: '+source(group)+'</small>'+
 '<details><summary>장소명 '+actual.ok.length+' / '+items.length+'개 확인 · 장소 고르기</summary><ul>'+stationList+'</ul></details>'+toggle;
 const rules=$('rules');
 $('adjust').textContent=limit?'계단까지 '+limit+'문 이내 · 기준 바꾸기':'추천 기준 바꾸기 · 현재 평균 우선';
 rules.innerHTML=['평균 우선','1문 이내','2문 이내','3문 이내'].map((lab,k)=>'<button data-rule="'+k+'" aria-pressed="'+(k===limit)+'">'+lab+'</button>').join('');
 $('choice').innerHTML=limit?'<b>AI 언급 '+actual.hits+' / '+total+'건</b> · 경로 전체가 '+focus+'문 이내'+(missing.length?'<br>'+[...new Set(missing.map(p=>names[p.end]))].join('·')+' 방면은 조건 초과':' · 모두 충족'):(!same&&hasAll?'<button class="flip" data-rule="'+focus+'">모든 역에서 '+focus+'문 이내로? <strong>'+fmt(opt.row.d)+'로 변경 →</strong></button>':'<b>평균 우선</b> · AI 언급 수를 반영했어요.');
 $('ride').textContent=fmt(best.d)+'에서 탔어요 →';
}
function setRule(k){
 limit=[1,2,3].includes(+k)?+k:0;
 best=limit?fitFor(ranking,items,limit)[0].row:ranking[0];
 ticketInfo();$('research').hidden=$('twist').hidden;proofOfChoice();compare();setDoor(best.d);updateSave();
}

function init(){
 $('dest').innerHTML=groups.map(q=>'<optgroup label="'+q.label+'">'+option(q.slug,q.label+' · 모두 보기')+q.items.map(p=>option(p.id,p.name+' · '+names[p.end]+'역')).join('')+'</optgroup>').join('');
 $('stop').innerHTML=names.map((n,i)=>option(i,n+'역')).join('');
 $('car').innerHTML=Array.from({length:10},(_,i)=>option(i+1,i+1+'호차')).join('');
 $('door').innerHTML=[1,2,3,4].map(i=>option(i,i+'번 문')).join('');
 $('refs').innerHTML=links.map((l,i)=>'<a href="https://kjihacheol.com/article/'+l+'-station-fast-exit?lang=ko">'+names[i]+'</a>').join(' ');
 const h=location.hash.slice(1);
 const [id,part]=h.split('/');
 const params=new URLSearchParams(location.search);
 choose(all.includes(id)?id:key,+(part||params.get('to')),+(params.get('gap')||0));
 $('stop').value='1';
 quick();
 $('notice').textContent=initialNotice;
 const today=new Date().getTime()+9*3600000;
 if(groups.some(q=>today-Date.parse(q.week)>=7*86400000)) $('notice').textContent+=' 새 주 측정을 기다리는 중이에요. 아래 표시된 주의 자료로 계산해요.';
 trial();recoverWalk();
}
function choose(k,target=0,rule=0){
 for(const q of groups){const opt=[...$('dest').options].find(x=>x.value===q.slug);if(opt)opt.textContent=q.label+' · 모두 보기'}
 group=groups.find(q=>q.slug===k||q.items.some(p=>p.id===k))||groups[0];
 place=group.items.find(p=>p.id===k);
 $('dest').value=place?place.id:group.slug;
 fixed=!place&&group.items.some(p=>p.end===target)?target:0;
 for(const opt of $('dest').options)if(opt.value===group.slug)opt.textContent=group.label+' · '+(fixed?names[fixed]+'역':'모두 보기');
 $('footSource').href=group.src;
 items=place?[place]:fixed?group.items.filter(p=>p.end===fixed):group.items;
 ranking=rank(items);best=ranking[0];end=Math.max(...items.map(p=>p.end));
 $('raw').innerHTML='<p>'+esc(group.question)+'<br><small>출처: '+source(group)+' · 이 구간에 연결된 이름 '+group.items.length+'개</small></p><ul>'+group.items.map(p=>'<li><a data-pick="'+p.id+'" href="'+p.id+'.html">'+esc(p.name)+' · '+names[p.end]+'역</a><small>'+p.count+'개 AI 언급 · '+source(group)+'</small></li>').join('')+'</ul>';
 $('compare').innerHTML='<h2>중간에 내리면 몇 문 차이일까?</h2><p>위는 비교할 문, 아래는 선택한 기준의 추천 문이에요. 숫자는 계단 쪽 문과의 간격이고 0은 바로 그 문이에요.</p><div id="rails"></div><details><summary>40개 문 직접 비교하기</summary><div id="grid"></div></details>';
 setRule(rule);phase='on';
}
function compare(){
 const a=ranking.find(v=>v.d===other);
 const rail=r=>'<div class="rail"><b>'+fmt(r.d)+'</b>'+r.gaps.slice(0,end).map(n=>'<span class="'+(n===0?'zero':n>=3?'far':'')+'">'+n+'</span>').join('')+'</div>';
 const weights=items.reduce((a,p)=>{a[p.end]=(a[p.end]||0)+p.count;return a},{});
 const terms=Object.entries(weights).map(([i,w])=>names[i]+' '+Math.max(...best.gaps.slice(0,+i))+'문 간격 × '+w+'건').join(' + ');
 const count=items.reduce((n,p)=>n+p.count,0);
 const diff=best.gaps.slice(0,end).map((n,i)=>({delta:a.gaps[i]-n,i:i+1,from:a.gaps[i],to:n})).sort((a,b)=>b.delta-a.delta);
 const pair=x=>names[x.i]+'역 '+x.from+' → '+x.to+'문 간격';
 const good=diff[0],bad=diff[diff.length-1];
 const detail=[good.delta>0?pair(good):'',bad.delta<0?pair(bad):''].filter(Boolean).join(' · ');
 $('rails').innerHTML='<div class="rail labels"><b>문</b>'+names.slice(1,end+1).map(n=>'<span>'+n+'</span>').join('')+'</div>'+rail(a)+rail(best)+(detail?'<p>'+detail+'</p>':'')+'<p><b>경로별 최대 간격의 가중평균<br>'+a.avg+' → '+best.avg+'문 간격</b></p><small>추천 문 계산식<br>('+terms+') ÷ '+count+'건 = <bdi>'+best.avg+'</bdi>'+'<br>언급 수로 계산한 비교값이에요. 이동 시간은 별도예요.<br>'+source(group)+'</small>';
 $('grid').innerHTML=doors.map(d=>'<button data-other="'+d+'" aria-pressed="'+(d===other)+'">'+fmt(d)+'<small>'+ranking.find(v=>v.d===d).avg+'</small></button>').join('');
}
function setDoor(d){$('car').value=Math.floor(d/10);$('door').value=d%10}
function mode(live){
 $('returnPlan').hidden=!live;$('doorPanel').open=false;
 if(!live)$('stops').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',false));
 $('pre').hidden=live;$('live').hidden=!live;$('my').hidden=true;
 $('rush').setAttribute('aria-pressed',live);$('plan').setAttribute('aria-pressed',!live);
 quick();if(live){phase='on';arrival()}
 window.scrollTo(0,0);
}
function arrival(){
 const s=+$('stop').value,d=myDoor(),a=near(d,s);
 stationPicker(s,d);
 const supported=s===1||s===2;
 if(supported)$('pair').value=s;else $('clock').open=false;
 $('when').textContent='예상 시간 바꾸기';
 $('clock').hidden=phase!=='on';
 loadWalk();
 const current=names[s]+'역',gate=s?'밖':'안';
 $('doorPanel').hidden=phase!=='on';
 $('doorSummary').textContent=known?fmt(d)+' 기준 · 탑승 문 변경 및 저장':'내가 탄 문을 알면 가까운 계단 찾기';
 $('returnPlan').hidden=false;
 $('stops').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',s===i));
 $('clock').hidden=!supported||phase!=='on'||((place||fixed)&&s>=end);
 $('fitFold').hidden=!known||phase!=='on';
 if($('clock').hidden)$('decision').hidden=true;
 let block='<small>'+(place?'목적지 '+short(place.name)+' · '+names[end]+'역':'강남 → 잠실 방면')+(known?' · '+fmt(d)+' 기준':'')+'</small><div class="stopTitle"><h2>'+current+' 화장실</h2><button id="star" aria-pressed="'+(savedStation()===s)+'" aria-label="자주 내리는 역으로 저장">'+(savedStation()===s?'★ 저장됨':'☆ 저장')+'</button></div><div class="where"><strong>개찰구 '+gate+'</strong><b>'+signs[s]+'</b></div>';
 if(phase==='on'){
  if((place||fixed)&&s===end)block+='<p><b>목적지 역이에요.</b></p>';
  if((place||fixed)&&s>end)block+='<p>선택한 목적지 역을 지났어요. 이동 방향을 확인하세요.</p>';
  if(known)block+='<p>가까운 계단 쪽 문 <b>'+a.at+'</b> · '+(a.gap?a.gap+'문 간격':'지금 이 문')+'</p><small>화장실로 이어지는 계단은 현장 표지를 확인하세요.</small>';
  else block+='<small>'+(s?'나가기 전 재승차 조건을 확인하세요.':'개찰구를 나가지 마세요.')+' 현장 표지 우선.</small>';
  block+='<button class="primary" id="exit">'+current+'에서 내렸어요 →</button>';
  if(s<6&&(!(place||fixed)||s<end)){
   const b=near(d,s+1);
   block+='<button class="route" id="next">다음 역 '+names[s+1]+'<span>'+(known?b.at+' · '+b.gap+'문 간격':signs[s+1].split(' · ')[0]+' · 개찰구 밖')+' ›</span></button>';
  }
  if(s>=1&&s<=3&&!walkStart) block+='<button id="walkExit">내릴 때 누르기 · 도보 시간 재기</button>';
 }else if(phase==='exit'){
  block+='<p>① '+(s?'개찰구를 나가기 전 재승차 조건을 확인하세요.':'개찰구를 나가기 전에 역무실 쪽으로 가세요.')+'<br>② 화장실 표지를 따라가세요.</p>'+map(current+' 2호선 화장실','주변 화장실 지도 검색')+'<button id="tell">친구에게 보낼 문구 공유</button><button class="primary" id="finish">다녀왔어요 · 다음 이동 보기</button>';
 }else{
  if(s<(place||fixed?end:names.length-1)){
   block+='<p>다음 역이 <b>'+names[s+1]+'</b>인 승강장을 확인하세요. '+(place||fixed?names[end]+'역까지 '+(end-s)+'정거장 남았어요.':'목적지를 정하면 남은 정거장을 알려 드려요.')+'</p><button class="primary" id="resume">다시 탔어요 · '+names[s+1]+'역으로 →</button>';
  }else if(s===end&&(place||fixed))block+='<p>목적지 역이에요.</p>';
  else block+='<p>이 구간에서 이동할 목적지를 다시 확인해 주세요.</p>';
  if(!place&&!fixed&&s<names.length-1){
   const possible=group.items.filter(p=>p.end>s);
   if(possible.length)block+='<p>이제 목적지를 정했나요?</p><select id="lateDest" aria-label="재탑승 목적지 선택"><option value="">목적지 고르기</option>'+possible.map(p=>option(p.id,p.name+' · '+names[p.end]+'역')).join('')+'</select>';
  }
  if(place) block+=map(place.name,short(place.name)+' 지도 열기');
  block+='<button id="reset">목적지 다시 선택</button>';
 }
 $('arrival').innerHTML='<div class="paper">'+block+'</div>';
 $('star').onclick=()=>{
  try{
   if(savedStation()===s)localStorage.removeItem('cham-stop-v4');else localStorage.setItem('cham-stop-v4',s);
   markStation();arrival();note(savedStation()===s?'첫 화면에 '+current+' 바로가기를 만들었어요.':'저장을 해제했어요.');
  }catch{note('이 브라우저는 저장이 꺼져 있어요.')}
 };
 if($('tell'))$('tell').onclick=()=>tellFriend(s);
 if($('lateDest'))$('lateDest').onchange=()=>{
  const value=$('lateDest').value;
  if(!value)return;
  select(value);setDoor(d);phase='done';arrival();$('arrival').scrollIntoView({block:'center'});
 };
 $('fit').hidden=phase!=='on';
 const radius=limit||1;
 const matches=group.items.filter(p=>p.end>=s&&Math.max(...stairs.slice(s,p.end+1).map((_,i)=>near(d,s+i).gap))<=radius);
 $('fit').innerHTML='<h2>이 문에서 갈 만한 추천지</h2><p>'+fmt(d)+'에서 '+current+'부터 목적지까지, 어느 역에서 내려도 계단 쪽 문이 '+radius+'문 이내인 후보예요.</p><small>'+group.label+' · '+source(group)+'</small>'+(matches.length?matches.map(p=>'<button data-fit="'+p.id+'">'+short(p.name)+' · '+names[p.end]+'역 →</button>').join(''):'<p>조건에 맞는 후보가 없어요. 다른 문을 선택하거나 타기 전 추천을 확인하세요.</p>');
}
function trial(){
 const i=+$('pair').value,a=+$('walk1').value,b=+$('walk2').value,delta=a-120-b;
 const station=+$('stop').value;
 const savedWalk=daily().walk,door=known?myDoor():0;
 const mine=savedWalk[i+'-'+door]===a&&savedWalk[(i+1)+'-'+door]===b;
 const prompt=$('decision');
 prompt.hidden=station!==i||phase!=='on'||(station!==1&&station!==2)||((place||fixed)&&station>=end);
 if($('rememberWalk'))$('rememberWalk').textContent=mine?'이 도보 시간으로 저장됨':'두 역 도보 시간 저장';
 $('clockHint').textContent=station===i?'지금 '+names[i]+'역과 다음 '+names[i+1]+'역을 비교해요.':names[station]+'역 기준 결과는 아니에요. 아래는 '+names[i]+'역 출발 예시예요.';
 if(['walk1','walk2'].some(k=>!$(k).value||!Number.isInteger(+$(k).value)||+$(k).value<0||+$(k).value>1800)){
  prompt.textContent='도보 시간 확인하기 ↓';$('trial').textContent='0부터 1800까지 초 단위 정수를 입력하세요.';return
 }
 const span=n=>(n>=60?Math.floor(n/60)+'분':'')+(n%60||!n?' '+n%60+'초':'');
 const faster=delta===0?'두 역이 같아요':names[delta>0?i+1:i]+'역이 '+span(Math.abs(delta))+' 빨라요';
 const edited=$('clock').open;
 prompt.innerHTML=mine||edited?'<b>'+faster+'</b><small>'+(mine?'내 기록':'입력 예시')+' · 평일 열차 가정 · 변경 ↓</small>':'지금 내릴까? 두 역 시간 비교 ↓';

 $('trial').innerHTML='<b>'+(delta===0?'같은 시각이에요.':names[delta>0?i+1:i]+'역 하차가 '+span(Math.abs(delta))+' 빠른 조건이에요.')+'</b><br>'+names[i]+' 하차 · 도보 '+span(a)+'<br>'+names[i+1]+' 하차 · 열차 2분 + 도보 '+span(b)+' = '+span(120+b)+'<br><small>다음 역에서 2분 넘게 덜 걸어야 이득이에요.</small>';
 if(station===i&&phase==='on'&&(!(place||fixed)||i<end)){
  $('trial').insertAdjacentHTML('beforeend','<button id="actNow">'+(delta>0?names[i+1]+'역 안내 보기 →':names[i]+'역 안내 보기 →')+'</button>');
  $('actNow').onclick=()=>{$('stop').value=delta>0?i+1:i;$('clock').open=false;arrival();window.scrollTo(0,0)};
 }
}
$('decision').onclick=()=>{$('clock').open=true;trial();$('clock').scrollIntoView({block:'start'})};
$('clock').ontoggle=trial;
const saveKey='cham-v2';
function saved(){try{const r=JSON.parse(localStorage.getItem(saveKey));return r&&all.includes(r.k)&&doors.includes(r.d)?r:null}catch{return null}}
function updateSave(){const r=saved();$('save').textContent=r?.k===$('dest').value&&(r.fixed||0)===fixed&&(r.limit||0)===limit&&r.week===group.week&&r.d===best.d?'저장됨':'표 저장'}
function remember(){
 $('my').hidden=true;
 try{localStorage.setItem(saveKey,JSON.stringify({k:$('dest').value,d:best.d,week:group.week,fixed,limit}));quick();updateSave();note('이 기기에 표 1장을 저장했어요. 상단 내 기록에서 열어요.')}
 catch{note('저장이 차단됐어요. 공유로 주소를 복사하세요.')}
}
function showSaved(){
 const r=saved();$('my').hidden=!$('my').hidden;
 $('my').innerHTML=r?'<b>'+(r.fixed&&names[r.fixed]?names[r.fixed]+'역 · ':'')+esc([...$('dest').options].find(v=>v.value===r.k).text)+' · '+fmt(r.d)+'</b><br>'+esc(r.week)+' 주 저장<br><button id="open">이번 주와 비교</button><button id="clear">삭제</button>':'목적지를 고르고 표 저장을 누르면 다음에 바로 열 수 있어요. 이 기기에 한 장만 저장됩니다.';
 recordList();
}
function routeLink(k){
 const q=new URLSearchParams();
 if(fixed)q.set('to',fixed);
 if(limit)q.set('gap',limit);
 return k+'.html'+(q.toString()?'?'+q:'');
}
function select(k,target=0,rule=limit){
 choose(k,target,rule);
 try{history.replaceState(null,'',direct?'#'+k+(fixed?'/'+fixed:''):routeLink(k))}catch{}
 if(!direct){
  const label=place?place.name+' · '+names[end]+'역':group.label+(fixed?' · '+names[fixed]+'역':'');
  document.title=label+' | 참을역 · 2호선 화장실과 탑승 문';
  document.querySelector('link[rel="canonical"]').href=location.href;
  document.querySelector('meta[property="og:url"]').content=location.href;
  document.querySelector('meta[property="og:title"]').content=document.title;
 }
}
$('dest').onchange=()=>select($('dest').value);
$('plan').onclick=()=>mode(false);$('rush').onclick=()=>mode(true);
$('confirmDoor').onclick=()=>{known=true;phase='on';$('doorPanel').open=false;arrival();$('arrival').scrollIntoView({block:'center'})};
$('returnPlan').onclick=()=>mode(false);
$('ride').onclick=()=>{known=true;setDoor(best.d);$('stop').value=1;mode(true)};
$('saved').onclick=showSaved;$('save').onclick=remember;
$('share').onclick=async()=>{
 const url=new URL(routeLink($('dest').value),location.href).href;
 const span=best.gaps.slice(0,end);
 const text='강남역 '+fmt(best.d)+'에서 만나자! '+(fixed?names[fixed]+'역 방면':$('dest').selectedOptions[0].text)+'\n'+end+'개 역에서 계단 쪽 문까지 최대 '+Math.max(...span)+'문 차이야.'+'\n'+(limit?limit+'문 이내 기준':'평균 우선')+' · '+group.week+' 주 · '+group.src;
 await shareText(text,direct?'':url)
};
for(const k of ['stop','car','door'])$(k).onchange=()=>{if(k!=='stop')known=true;phase='on';arrival()};
$('walk1').oninput=$('walk2').oninput=trial;$('pair').onchange=loadWalk;
document.addEventListener('click',e=>{
 const el=e.target.closest('button,a');if(!el)return;
 const v=el.dataset,s=+$('stop').value;
 if(v.quick!==undefined){
  if($('live').hidden){known=false;select(groups[0].slug,0,0)}
  $('stop').value=v.quick;$('clock').open=false;mode(true);return
 }
 if(v.rule!==undefined){
  const fromProof=!!el.closest('#proof');const inside=!!el.closest('#custom');
  select($('dest').value,fixed,+v.rule);
  if(fromProof)$('ticket').scrollIntoView({block:'center'});
  else if(inside)$('rules').querySelector('[aria-pressed=true]').focus({preventScroll:true});
  return
 }
 if(v.go){select(v.go);mode(false);return}
 if(v.final!==undefined){select(group.slug,+v.final);return}
 if(v.station!==undefined){$('stop').value=v.station;phase='on';arrival();return}
 if(el.id==='commute'){openCommute();return}
 if(v.other){other=+v.other;compare();$('compare').scrollIntoView();return}
 if(v.fit){phase='on';const d=myDoor();select(v.fit);setDoor(d);arrival();note('목적지 선택 · '+names[end]+'역까지 '+(end-s)+'정거장');window.scrollTo(0,0);return}
 if(direct&&(el.closest('#questions')||el.className==='word')){
  e.preventDefault();select(el.className==='word'?groups[0].slug:el.getAttribute('href').split('.')[0]);mode(false);return
 }
 if(v.pick&&direct){e.preventDefault();select(v.pick);mode(false);return}
 if(el.id==='open'){
  const r=saved();if(!r)return;
  select(r.k,r.fixed,r.limit||0);mode(false);note('저장한 문 '+fmt(r.d)+' → 현재 추천 '+fmt(best.d));return
 }
 if(el.id==='clear'){try{localStorage.removeItem(saveKey)}catch{note('저장된 표를 삭제할 수 없어요.');return}$('my').hidden=true;quick();updateSave();return}
 if(el.id==='walkExit'){phase='exit';startWalk()}
 else if(el.id==='exit')phase='exit';
 else if(el.id==='finish')phase='done';
 else if(el.id==='resume'||el.id==='next'){$('stop').value=s+1;phase='on'}
 else if(el.id==='reset'){mode(false);return}
 else return;
 arrival();(walkStart?$('timer'):$('live')).scrollIntoView();
});
try{init();clearTimeout(window.waiting);window.chamReady=true;$('rescue').hidden=true;$('stops').style.display=''}catch(e){
 $('notice').textContent='탑승 정보를 열지 못했어요. 새로고침하거나 아래 원문을 확인하세요.';
 clearTimeout(window.waiting);throw e
}
