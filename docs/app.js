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
 $('ticket').innerHTML='<div class="pass"><div class="between"><div><small>강남역 추천 탑승 문</small><b>'+fmt(best.d)+'</b><em>'+cars+'호차 '+best.d%10+'번 문</em></div>'+lineArt+'</div><div class="train" aria-label="추천 호차">'+line+'</div></div>'+footprint(best,end)+'<small>AI 언급 '+tag+'<br>출처: '+source(group)+'</small>';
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
  if(/^[123]-\d{2,3}$/.test(k)&&doors.includes(+k.split('-')[1])&&validSec(v))walk[k]=v;
 }
 return {pin:pin&&doors.includes(pin.d)&&Number.isInteger(pin.s)&&names[pin.s]?pin:null,walk}
}
function keep(data){
 try{localStorage.setItem(localKey,JSON.stringify(data));quick();return true}
 catch{note('이 브라우저에서는 기록을 저장할 수 없어요.');return false}
}
function quick(){
 const {pin,walk}=daily();
 $('saved').textContent='내 기록'+(saved()||pin||Object.keys(walk).length?' •':'');
 $('again').hidden=!pin||!$('live').hidden;
 $('again').innerHTML=pin?'<button id="commute">내 출근길  ·  '+names[pin.s]+'역 '+fmt(pin.d)+'에서 바로 보기 →</button>':'';
}
function openCommute(){
 const pin=daily().pin;if(!pin)return;
 select(groups[0].slug);setDoor(pin.d);$('stop').value=pin.s;mode(true);
 const w=daily().walk;
 $('clock').open=(pin.s===1||pin.s===2)&&validSec(w[pin.s+'-'+pin.d])&&validSec(w[(pin.s+1)+'-'+pin.d]);
}
function stationPicker(s,d){
 $('stationLine').innerHTML=names.map((n,i)=>'<button data-station="'+i+'" aria-pressed="'+(s===i)+'">'+n+'</button>').join('');
 const pin=daily().pin,active=pin?.s===s&&pin?.d===d;
 $('pin').textContent=active?'내 출근길 저장됨 · 해제':names[s]+'역 '+fmt(d)+' 출근길로 저장';
 $('pin').onclick=()=>{
  const data=daily();data.pin=active?null:{s,d};
  if(keep(data)){stationPicker(s,d);note(active?'출근길을 지웠어요.':'다음에 첫 화면에서 바로 열 수 있어요.')}
 };
}
function loadWalk(){
 const i=+$('pair').value, d=myDoor(),record=daily().walk;
 $('firstWalk').textContent=names[i]+' 도보 (초)';
 $('lastWalk').textContent=names[i+1]+' 도보 (초)';
 const w=[record[i+'-'+d],record[(i+1)+'-'+d]];
 $('walk1').value=w[0]??90;$('walk2').value=w[1]??60;
 $('personal').innerHTML='<small>'+fmt(d)+' 기준 · '+w.map((v,j)=>names[i+j]+' '+(v==null?'예시':'내 기록 '+v+'초')).join(' / ')+'</small><button id="rememberWalk">두 역 도보 시간 저장</button>';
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
 records.map(([k,v])=>{const [i,d]=k.split('-');return '<p>'+names[i]+'역 · '+fmt(+d)+' 도보 '+v+'초</p>'}).join('')+'<small>직접 입력한 값만 이 기기에 보관해요. 공유 링크에 포함되지 않아요.</small>'+(pin||records.length?'<br><button id="delCommute">출근길과 도보 기록 지우기</button>':''));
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
function init(){
 $('dest').innerHTML=groups.map(q=>'<optgroup label="'+q.label+'">'+option(q.slug,q.label+' · 모두 보기')+q.items.map(p=>option(p.id,p.name+' · '+names[p.end]+'역')).join('')+'</optgroup>').join('');
 $('stop').innerHTML=names.map((n,i)=>option(i,n+'역')).join('');
 $('car').innerHTML=Array.from({length:10},(_,i)=>option(i+1,i+1+'호차')).join('');
 $('door').innerHTML=[1,2,3,4].map(i=>option(i,i+'번 문')).join('');
 $('refs').innerHTML=links.map((l,i)=>'<a href="https://kjihacheol.com/article/'+l+'-station-fast-exit?lang=ko">'+names[i]+'</a>').join(' ');
 const h=location.hash.slice(1);
 const [id,part]=h.split('/');
 choose(all.includes(id)?id:key,+(part||new URLSearchParams(location.search).get('to')));
 $('stop').value='1';
 quick();
 $('notice').textContent=initialNotice;
 const today=new Date().getTime()+9*3600000;
 if(groups.some(q=>today-Date.parse(q.week)>=7*86400000)) $('notice').textContent+=' 새 주 측정을 기다리는 중이에요. 아래 표시된 주의 자료로 계산해요.';
 trial();
}
function choose(k,target=0){
 for(const q of groups){const opt=[...$('dest').options].find(x=>x.value===q.slug);if(opt)opt.textContent=q.label+' · 모두 보기'}
 group=groups.find(q=>q.slug===k||q.items.some(p=>p.id===k))||groups[0];
 place=group.items.find(p=>p.id===k);
 $('dest').value=place?place.id:group.slug;
 for(const opt of $('dest').options)if(opt.value===group.slug)opt.textContent=group.label+' · '+(fixed?names[fixed]+'역':'모두 보기');
 fixed=!place&&group.items.some(p=>p.end===target)?target:0;
 items=place?[place]:fixed?group.items.filter(p=>p.end===fixed):group.items;
 ranking=rank(items);best=ranking[0];end=Math.max(...items.map(p=>p.end));
 ticketInfo();
 $('raw').innerHTML='<p>'+esc(group.question)+'<br><small>출처: '+source(group)+' · 이 구간에 연결된 이름 '+group.items.length+'개</small></p><ul>'+group.items.map(p=>'<li><a data-pick="'+p.id+'" href="'+p.id+'.html">'+esc(p.name)+' · '+names[p.end]+'역</a><small>'+p.count+'개 AI 언급 · '+source(group)+'</small></li>').join('')+'</ul>';
 $('compare').innerHTML='<h2>중간에 내리면 몇 문 차이일까?</h2><p>위는 비교할 문, 아래는 추천 문이에요. 숫자는 계단 쪽 문과의 간격이고 0은 바로 그 문이에요.</p><div id="rails"></div><details><summary>40개 문 직접 비교하기</summary><div id="grid"></div></details>';
 compare();
 setDoor(best.d);phase='on';updateSave();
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
 $('when').textContent=supported?'지금 내릴까, 한 정거장 더 갈까?':'다른 구간 시간 비교 · 역삼~삼성';
 $('clock').hidden=phase!=='on';
 loadWalk();
 const current=names[s]+'역',gate=s?'밖':'안';
 let block='<small>'+(place?'목적지 '+short(place.name)+' · '+names[end]+'역':'강남 → 잠실 방면')+' · '+fmt(d)+' 기준</small><h2>'+current+' · 개찰구 '+gate+'</h2><p><b>'+signs[s]+'</b></p>';
 if(phase==='on'){
  if((place||fixed)&&s===end)block+='<p><b>목적지 역이에요.</b></p>';
  if((place||fixed)&&s>end)block+='<p>선택한 목적지 역을 지났어요. 이동 방향을 확인하세요.</p>';
  block+='<p>계단 쪽 문 <b>'+a.at+'</b> · '+(a.gap?a.gap+'문 간격':'지금 이 문')+'</p><small>계단과 화장실의 연결은 현장 표지를 확인하세요.</small><button class="primary" id="exit">'+current+'에서 내렸어요 →</button>';
  if(s<6&&(!(place||fixed)||s<end)){
   const b=near(d,s+1);
   block+='<button class="route" id="next">다음 역 '+names[s+1]+'<span>'+b.at+' · '+b.gap+'문 간격 ›</span></button>';
  }
 }else if(phase==='exit'){
  block+='<p>① '+(s?'개찰구를 나가기 전 재승차 조건을 확인하세요.':'개찰구를 나가기 전에 역무실 쪽으로 가세요.')+'<br>② 화장실 표지를 따라가세요.<br>'+signs[s]+'</p>'+map(current+' 2호선 화장실','주변 화장실 지도 검색')+'<button class="primary" id="finish">다녀왔어요 · 다음 이동 보기</button>';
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
 if($('lateDest'))$('lateDest').onchange=()=>{
  const value=$('lateDest').value;
  if(!value)return;
  select(value);setDoor(d);phase='done';arrival();$('arrival').scrollIntoView({block:'center'});
 };
 $('fit').hidden=phase!=='on';
 const matches=group.items.filter(p=>p.end>=s&&Math.max(...stairs.slice(s,p.end+1).map((_,i)=>near(d,s+i).gap))<=1);
 $('fit').innerHTML='<h2>이 문에서 갈 만한 추천지</h2><p>'+fmt(d)+'에서 '+current+'부터 목적지까지, 어느 역에서 내려도 계단 쪽 문이 한 간격 이내인 후보예요.</p><small>'+group.label+' · '+source(group)+'</small>'+(matches.length?matches.map(p=>'<button data-fit="'+p.id+'">'+short(p.name)+' · '+names[p.end]+'역 →</button>').join(''):'<p>조건에 맞는 후보가 없어요. 다른 문을 선택하거나 타기 전 추천을 확인하세요.</p>');
}
function trial(){
 const i=+$('pair').value,a=+$('walk1').value,b=+$('walk2').value,delta=a-120-b;
 const station=+$('stop').value;
 const savedWalk=daily().walk,door=myDoor();
 const mine=savedWalk[i+'-'+door]===a&&savedWalk[(i+1)+'-'+door]===b;
 const prompt=$('decision');
 prompt.hidden=station!==i||phase!=='on'||(station!==1&&station!==2)||((place||fixed)&&station>=end);
 if($('rememberWalk'))$('rememberWalk').textContent=mine?'이 도보 시간으로 저장됨':'두 역 도보 시간 저장';
 $('clockHint').textContent=station===i?'선택한 '+names[i]+'역에서 비교해요.':names[station]+'역 기준 결과는 아니에요. 아래는 '+names[i]+'역 출발 예시예요.';
 if(['walk1','walk2'].some(k=>!$(k).value||!Number.isInteger(+$(k).value)||+$(k).value<0||+$(k).value>1800)){
  prompt.textContent='도보 시간 확인하기 ↓';$('trial').textContent='0부터 1800까지 초 단위 정수를 입력하세요.';return
 }
 const faster=delta===0?'두 역이 같아요':names[delta>0?i+1:i]+'역이 '+Math.abs(delta)+'초 빨라요';
 const edited=$('clock').open;
 prompt.innerHTML=mine||edited?'<b>'+faster+'</b><small>'+(mine?'내 기록':'입력 예시')+' · 평일 열차 가정 · 변경 ↓</small>':'지금 내릴까? 두 역 시간 비교 ↓';
 const stamp=secs=>new Date(secs*1000).toISOString().slice(11,19),t=9*3600+54*60+30+120*(i-1);
 $('trial').innerHTML='<b>'+(delta===0?'같은 시각이에요.':names[delta>0?i+1:i]+'역 하차가 '+Math.abs(delta)+'초 빠른 조건이에요.')+'</b><br>예상 도착 · '+names[i]+' '+stamp(t+a)+' / '+names[i+1]+' '+stamp(t+120+b)+'<br>뒤 역의 도보가 120초 넘게 짧아야 역전돼요.';
}
$('decision').onclick=()=>{$('clock').open=true;trial();$('clock').scrollIntoView({block:'start'})};
$('clock').ontoggle=trial;
const saveKey='cham-v2';
function saved(){try{const r=JSON.parse(localStorage.getItem(saveKey));return r&&all.includes(r.k)&&doors.includes(r.d)?r:null}catch{return null}}
function updateSave(){const r=saved();$('save').textContent=r?.k===$('dest').value&&(r.fixed||0)===fixed&&r.week===group.week&&r.d===best.d?'저장됨':'표 저장'}
function remember(){
 $('my').hidden=true;
 try{localStorage.setItem(saveKey,JSON.stringify({k:$('dest').value,d:best.d,week:group.week,fixed}));quick();updateSave();note('이 기기에 표 1장을 저장했어요. 상단 내 기록에서 열어요.')}
 catch{note('저장이 차단됐어요. 공유로 주소를 복사하세요.')}
}
function showSaved(){
 const r=saved();$('my').hidden=!$('my').hidden;
 $('my').innerHTML=r?'<b>'+(names[r.fixed]?names[r.fixed]+'역 · ':'')+esc([...$('dest').options].find(v=>v.value===r.k).text)+' · '+fmt(r.d)+'</b><br>'+esc(r.week)+' 주 저장<br><button id="open">이번 주와 비교</button><button id="clear">삭제</button>':'목적지를 고르고 표 저장을 누르면 다음에 바로 열 수 있어요. 이 기기에 한 장만 저장됩니다.';
 recordList();
}
function select(k,target=0){
 choose(k,target);
 try{history.replaceState(null,'',direct?'#'+k+(fixed?'/'+fixed:''):k+'.html'+(fixed?'?to='+fixed:''))}catch{}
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
$('ride').onclick=()=>{setDoor(best.d);$('stop').value=1;mode(true)};
$('saved').onclick=showSaved;$('save').onclick=remember;
$('share').onclick=async()=>{
 const url=new URL($('dest').value+'.html'+(fixed?'?to='+fixed:''),location.href).href;
 const {close,exceptions}=coverage(best,end);
 const text='강남역 '+fmt(best.d)+'에서 만나자! '+(fixed?names[fixed]+'역 방면':$('dest').selectedOptions[0].text)+'\n'+end+'개 역 중 '+close+'곳에서 계단 쪽 문까지 한 문 이내야.'+(exceptions.length?' 예외는 '+exceptions.join(', ')+'.':'');
 if(direct){note('이 파일에서는 탑승 문구만 공유해요.');}
 try{
  if(navigator.share)await navigator.share(direct?{text}:{text,url});
  else {await navigator.clipboard.writeText(text+(direct?'':' '+url));note('공유할 내용을 복사했어요.')}
 }catch(e){if(e.name!=='AbortError')prompt('아래 내용을 복사하세요.',text+(direct?'':' '+url))}
};
for(const k of ['stop','car','door'])$(k).onchange=()=>{phase='on';arrival()};
$('walk1').oninput=$('walk2').oninput=trial;$('pair').onchange=loadWalk;
document.addEventListener('click',e=>{
 const el=e.target.closest('button,a');if(!el)return;
 const v=el.dataset,s=+$('stop').value;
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
  select(r.k,r.fixed);mode(false);note('저장한 문 '+fmt(r.d)+' → 현재 추천 '+fmt(best.d));return
 }
 if(el.id==='clear'){try{localStorage.removeItem(saveKey)}catch{note('저장된 표를 삭제할 수 없어요.');return}$('my').hidden=true;quick();updateSave();return}
 if(el.id==='exit')phase='exit';
 else if(el.id==='finish')phase='done';
 else if(el.id==='resume'||el.id==='next'){$('stop').value=s+1;phase='on'}
 else if(el.id==='reset'){mode(false);return}
 else return;
 arrival();$('live').scrollIntoView();
});
try{init();clearTimeout(window.waiting);window.chamReady=true}catch(e){
 $('notice').textContent='탑승 정보를 열지 못했어요. 새로고침하거나 아래 원문을 확인하세요.';
 clearTimeout(window.waiting);throw e
}
