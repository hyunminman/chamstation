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
const train='<svg viewBox="0 0 122 90" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3"><rect x="31" y="6" width="60" height="70" rx="12"/><path d="M40 76l-9 10m51-10 9 10M51 13h20M37 57h48M61 22v27"/><rect x="39" y="21" width="44" height="28" rx="4"/><circle cx="44" cy="66" r="2"/><circle cx="78" cy="66" r="2"/><path d="M3 36h20l-6-6m6 6-6 6m102-6H99l6-6m-6 6 6 6"/></svg>';
function note(msg){clearTimeout(timer);$('toast').textContent=msg;timer=setTimeout(()=>$('toast').textContent='',3600)}
function source(q){return '<a target="_blank" rel="noopener" href="'+q.src+'">GenRank.com · '+esc(q.week)+' 주 ↗</a>'}
function map(q,label){return '<a class="btn" rel="noopener" target="_blank" href="https://map.naver.com/p/search/'+encodeURIComponent(q)+'">'+esc(label)+' ↗</a>'}
function option(k,v){return '<option value="'+k+'">'+esc(v)+'</option>'}
function init(){
 $('dest').innerHTML=groups.map(q=>'<optgroup label="'+q.label+'">'+option(q.slug,q.label+' · 아직 미정')+q.items.map(p=>option(p.id,p.name+' · '+names[p.end]+'역')).join('')+'</optgroup>').join('');
 $('stop').innerHTML=names.map((n,i)=>option(i,n+'역')).join('');
 $('car').innerHTML=Array.from({length:10},(_,i)=>option(i+1,i+1+'호차')).join('');
 $('door').innerHTML=[1,2,3,4].map(i=>option(i,i+'번 문')).join('');
 $('refs').innerHTML=links.map((l,i)=>'<a href="https://kjihacheol.com/article/'+l+'-station-fast-exit?lang=ko">'+names[i]+'</a>').join(' ');
 const h=location.hash.slice(1);
 choose(all.includes(h)?h:key);
 $('stop').value='1';
 if(saved()) $('saved').textContent='내 표 1';
 $('notice').textContent=initialNotice;
 const today=new Date().getTime()+9*3600000;
 if(groups.some(q=>today-Date.parse(q.week)>=7*86400000)) $('notice').textContent+=' 새 주 측정을 기다리는 중이에요. 아래 표시된 주의 자료로 계산해요.';
 trial();
}
function choose(k){
 group=groups.find(q=>q.slug===k||q.items.some(p=>p.id===k))||groups[0];
 place=group.items.find(p=>p.id===k);
 $('dest').value=place?place.id:group.slug;
 items=place?[place]:group.items;
 ranking=rank(items);best=ranking[0];end=Math.max(...items.map(p=>p.end));
 const votes=Array.from({length:names.length},(_,i)=>items.reduce((n,p)=>n+(p.end===i?p.count:0),0));
 const leader=votes.indexOf(Math.max(...votes)),solo=rank([{end:leader,count:1}])[0];
 other=solo.d===best.d?52:solo.d;
 const breakdown=votes.map((w,i)=>w?names[i]+' '+w+'건':'').filter(Boolean).join(' · ');
 const tag=place?names[end]+'역까지 '+end+'개 역':breakdown;
 const insight=place?'중간에 내려도 계단 쪽 문까지 최대 <b>'+Math.max(...best.gaps.slice(0,end))+'문 간격</b>이에요.':
 solo.d!==best.d?'<b>'+names[leader]+'역만 가면 '+fmt(solo.d)+'</b>인데, 다른 후보까지 언급 비중으로 따지면 <b>'+fmt(best.d)+'</b> 쪽이 유리해요.':
 '이 질문의 추천을 반영하면 <b>'+fmt(best.d)+'</b>에서 중간 하차 부담이 가장 작아요.';
 $('ticket').innerHTML='<div class="pass"><div class="between"><div><small>추천 탑승 문 · 강남역</small><b>'+fmt(best.d)+'</b></div>'+train+'</div><div class="train" aria-label="추천 호차">'+Array.from({length:10},(_,i)=>'<span class="'+(i+1===Math.floor(best.d/10)?'at':'')+'">'+(i+1)+'</span>').join('')+'</div></div><p>'+insight+'</p><small>'+tag+'<br>출처: '+source(group)+'</small>';
 $('raw').innerHTML='<p>'+esc(group.question)+'<br><small>출처: '+source(group)+' · 이 구간에 연결된 이름 '+group.items.length+'개</small></p><ul>'+group.items.map(p=>'<li><a data-pick="'+p.id+'" href="'+p.id+'.html">'+esc(p.name)+' · '+names[p.end]+'역</a><small>'+p.count+'개 AI 언급 · '+source(group)+'</small></li>').join('')+'</ul>';
 $('compare').innerHTML='<h2>중간에 내리면 몇 문 차이일까?</h2><p>각 역의 계단 쪽 문까지 간격이에요. 0이면 바로 그 문이에요.</p><div id="rails"></div><details><summary>40개 문 직접 비교하기</summary><div id="grid"></div></details>';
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
 const detail=(good.delta>0?pair(good):'')+(bad.delta<0?' · '+pair(bad):'');
 $('rails').innerHTML='<div class="rail labels"><b>문</b>'+names.slice(1,end+1).map(n=>'<span>'+n+'</span>').join('')+'</div>'+rail(a)+rail(best)+(detail?'<p>'+detail+'</p>':'')+'<p><b>경로별 최대 간격의 가중평균<br>'+a.avg+' → '+best.avg+'문 간격</b></p><small>추천 문 계산식<br>('+terms+') ÷ '+count+'건 = '+best.avg+'<br>언급 수로 계산한 비교값이에요. 이동 시간은 별도예요.<br>'+source(group)+'</small>';
 $('grid').innerHTML=doors.map(d=>'<button data-other="'+d+'" aria-pressed="'+(d===other)+'">'+fmt(d)+'<small>'+ranking.find(v=>v.d===d).avg+'</small></button>').join('');
}
function setDoor(d){$('car').value=Math.floor(d/10);$('door').value=d%10}
function mode(live){
 $('pre').hidden=live;$('live').hidden=!live;$('my').hidden=true;
 $('rush').setAttribute('aria-pressed',live);$('plan').setAttribute('aria-pressed',!live);
 if(live){phase='on';arrival()}
 window.scrollTo(0,0);
}
function arrival(){
 const s=+$('stop').value,d=10*(+$('car').value)+Number($('door').value),a=near(d,s);
 const supported=s===1||s===2;
 if(supported)$('pair').value=s;
 $('when').textContent=supported?'지금 내릴까, 한 정거장 더 갈까?':'다른 구간 시간 비교 · 역삼~삼성';
 $('clock').hidden=phase!=='on';
 trial();
 const current=names[s]+'역',gate=s?'밖':'안';
 let block='<small>'+(place?'목적지 '+short(place.name)+' · '+names[end]+'역':'강남 → 잠실 방면')+' · '+fmt(d)+' 기준</small><h2>'+current+' · 개찰구 '+gate+'</h2><p><b>'+signs[s]+'</b></p>';
 if(phase==='on'){
  if(place&&s===end)block+='<p><b>목적지 역이에요.</b></p>';
  if(place&&s>end)block+='<p>선택한 목적지 역을 지났어요. 이동 방향을 확인하세요.</p>';
  block+='<p>계단 쪽 문 <b>'+a.at+'</b> · '+(a.gap?a.gap+'문 간격':'지금 이 문')+'</p><small>계단과 화장실의 연결은 현장 표지를 확인하세요.</small><button class="primary" id="exit">'+current+'에서 내렸어요 →</button>';
  if(s<6&&(!place||s<end)){
   const b=near(d,s+1);
   block+='<button class="route" id="next">다음 역 '+names[s+1]+'<span>'+b.at+' · '+b.gap+'문 간격 ›</span></button>';
  }
 }else if(phase==='exit'){
  block+='<p>① '+(s?'개찰구를 나가기 전 재승차 조건을 확인하세요.':'개찰구를 나가기 전에 역무실 쪽으로 가세요.')+'<br>② 화장실 표지를 따라가세요.<br>'+signs[s]+'</p>'+map(current+' 2호선 화장실','주변 화장실 지도 검색')+'<button class="primary" id="finish">다녀왔어요 · 다음 이동 보기</button>';
 }else{
  if(s<end){
   block+='<p>다음 역이 <b>'+names[s+1]+'</b>인 승강장을 확인하세요. '+(place?names[end]+'역까지 '+(end-s)+'정거장 남았어요.':'목적지를 정하면 남은 정거장을 알려 드려요.')+'</p><button class="primary" id="resume">다시 탔어요 · '+names[s+1]+'역으로 →</button>';
  }else if(s===end&&place)block+='<p>목적지 역이에요. 지도로 남은 길을 확인하세요.</p>';
  else block+='<p>이 구간에서 이동할 목적지를 다시 확인해 주세요.</p>';
  if(place) block+=map(place.name,short(place.name)+' 지도 열기');
  block+='<button id="reset">목적지 다시 선택</button>';
 }
 $('arrival').innerHTML='<div class="paper">'+block+'</div>';
 const matches=group.items.filter(p=>p.end>=s&&Math.max(...stairs.slice(s,p.end+1).map((_,i)=>near(d,s+i).gap))<=1);
 $('fit').innerHTML='<h2>이 문에서 갈 만한 추천지</h2><p>'+fmt(d)+'에서 '+current+'부터 목적지까지, 어느 역에서 내려도 계단 쪽 문이 한 간격 이내인 후보예요.</p><small>'+group.label+' · '+source(group)+'</small>'+(matches.length?matches.map(p=>'<button data-fit="'+p.id+'">'+short(p.name)+' · '+names[p.end]+'역 →</button>').join(''):'<p>조건에 맞는 후보가 없어요. 다른 문을 선택하거나 타기 전 추천을 확인하세요.</p>');
}
function trial(){
 const i=+$('pair').value,a=+$('walk1').value,b=+$('walk2').value,delta=a-120-b;
 const station=+$('stop').value;
 $('clockHint').textContent=station===i?'선택한 '+names[i]+'역에서 비교해요.':names[station]+'역 기준 결과는 아니에요. 아래는 '+names[i]+'역 출발 예시예요.';
 if(['walk1','walk2'].some(k=>!$(k).value||!Number.isInteger(+$(k).value)||+$(k).value<0||+$(k).value>1800)){
  $('trial').textContent='0부터 1800까지 초 단위 정수를 입력하세요.';return
 }
 const stamp=secs=>new Date(secs*1000).toISOString().slice(11,19),t=9*3600+54*60+30+120*(i-1);
 $('trial').innerHTML='예상 도착 · '+names[i]+' '+stamp(t+a)+' / '+names[i+1]+' '+stamp(t+120+b)+'<br><b>'+(delta===0?'같은 시각이에요.':names[delta>0?i+1:i]+' 하차가 '+Math.abs(delta)+'초 빠른 가정이에요.')+'</b><br>뒤 역의 도보가 120초 넘게 짧아야 역전돼요.';
}
const saveKey='cham-v2';
function saved(){try{const r=JSON.parse(localStorage.getItem(saveKey));return r&&all.includes(r.k)&&doors.includes(r.d)?r:null}catch{return null}}
function updateSave(){$('save').textContent=saved()?.k===$('dest').value?'저장됨':'표 저장'}
function remember(){
 $('my').hidden=true;
 try{localStorage.setItem(saveKey,JSON.stringify({k:$('dest').value,d:best.d,week:group.week}));$('saved').textContent='내 표 1';updateSave();note('이 기기에 표 1장을 저장했어요. 상단 내 표에서 열어요.')}
 catch{note('저장이 차단됐어요. 공유로 주소를 복사하세요.')}
}
function showSaved(){
 const r=saved();$('my').hidden=!$('my').hidden;
 $('my').innerHTML=r?'<b>'+esc([...$('dest').options].find(v=>v.value===r.k).text)+' · '+fmt(r.d)+'</b><br>'+esc(r.week)+' 주 저장<br><button id="open">이번 주와 비교</button><button id="clear">삭제</button>':'목적지를 고르고 표 저장을 누르면 다음에 바로 열 수 있어요. 이 기기에 한 장만 저장됩니다.';
}
function select(k){
 choose(k);
 try{history.replaceState(null,'',direct?'#'+k:k+'.html')}catch{}
 if(!direct){
  const label=place?place.name+' · '+names[end]+'역':group.label;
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
 const url=new URL($('dest').value+'.html',location.href).href;
 const text='강남역 '+fmt(best.d)+'에서 만나자! '+$('dest').selectedOptions[0].text;
 if(direct){note('미리보기에서는 탑승 문구를 공유해요.');}
 try{
  if(navigator.share)await navigator.share(direct?{text}:{text,url});
  else {await navigator.clipboard.writeText(text+(direct?'':' '+url));note('공유할 내용을 복사했어요.')}
 }catch(e){if(e.name!=='AbortError')prompt('아래 내용을 복사하세요.',text+(direct?'':' '+url))}
};
for(const k of ['stop','car','door'])$(k).onchange=()=>{phase='on';arrival()};
$('walk1').oninput=$('walk2').oninput=$('pair').onchange=trial;
document.addEventListener('click',e=>{
 const el=e.target.closest('button,a');if(!el)return;
 const v=el.dataset,s=+$('stop').value;
 if(v.other){other=+v.other;compare();$('compare').scrollIntoView();return}
 if(v.fit){phase='on';const d=10*(+$('car').value)+Number($('door').value);select(v.fit);setDoor(d);arrival();note('목적지 선택 · '+names[end]+'역까지 '+(end-s)+'정거장');window.scrollTo(0,0);return}
 if(direct&&(el.closest('#questions')||el.className==='word')){
  e.preventDefault();select(el.className==='word'?groups[0].slug:el.getAttribute('href').split('.')[0]);mode(false);return
 }
 if(v.pick&&direct){e.preventDefault();select(v.pick);mode(false);return}
 if(el.id==='open'){
  const r=saved();if(!r)return;
  select(r.k);mode(false);note('저장한 문 '+fmt(r.d)+' → 현재 추천 '+fmt(best.d));return
 }
 if(el.id==='clear'){try{localStorage.removeItem(saveKey)}catch{note('저장된 표를 삭제할 수 없어요.');return}$('my').hidden=true;$('saved').textContent='내 표';updateSave();return}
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
