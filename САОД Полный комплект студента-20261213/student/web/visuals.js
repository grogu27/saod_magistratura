/* Семантические диаграммы; идентичность объекта задаётся исходным индексом. */
(function(){
 'use strict';
 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const text=(x,y,t,cls='sub')=>`<text x="${x}" y="${y}" class="${cls}" text-anchor="middle">${esc(t)}</text>`;
 const rect=(x,y,w,h,t,fill='#e6edf2',key='')=>`<g ${key?`data-key="${key}"`:''}><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${fill}" stroke="#647d8c"/>${text(x+w/2,y+h/2+4,t,'')}</g>`;
 const arrow=(x,y,xx,yy)=>`<path d="M${x} ${y}L${xx} ${yy}" class="flow-arrow" marker-end="url(#arrow)"/>`;
 const val=x=>typeof x==='object'?`${Number(x.score.toFixed(2))} #${x.id}`:Number(x.toFixed(2));
 const blocks=(a,y,ids=null,fill=()=> '#e6edf2')=>a.map((v,i)=>rect(16+(i%8)*79,y+Math.floor(i/8)*59,72,40,val(v),fill(i),`object-${ids?.[i]??v?.id??i}`)+text(52+(i%8)*79,y+Math.floor(i/8)*59+53,`#${ids?.[i]??v?.id??i}`)).join('');
 function extra(m,f,trace){
  const s=f.state,o=trace.options;let html='',h=0;
  if(m.topic==='intro'){
   html=rect(110,18,140,52,`Элемент: ${s.array?.[s.current]??'—'}`)+arrow(255,44,360,44)+rect(365,18,170,52,`Сумма: ${s.sum??0}`,'#d1f1e0')+text(330,103,`Прочитано ${f.stats.processed} из ${trace.input.length}; аккумуляторов: ${f.stats.peak_slots}`);h=125;
  }else if(m.topic==='vectors'){
   const i=s.current,p=s.points?.[i],q=s.query;
   if(p&&q){let a=q,b=p;if(o.normalize||o.metric==='cosine'){a=q.map(x=>x/Math.hypot(...q));b=p.map(x=>x/Math.hypot(...p));}
    html=text(330,22,`#${i}: вклад каждой координаты (${o.metric==='cosine'?'скалярное произведение':'квадрат разности'})`);
    a.forEach((x,j)=>{html+=rect(20+(j%6)*105,40+Math.floor(j/6)*50,98,35,`j=${j+1}: ${(o.metric==='cosine'?x*b[j]:(x-b[j])**2).toFixed(3)}`);});h=90+Math.ceil(a.length/6)*50;
   }
   const ranking=(s.scores||[]).map((score,id)=>({score,id})).sort((a,b)=>a.score-b.score||a.id-b.id);
   html+=text(330,h+15,'Текущий рейтинг вычисленных расстояний')+blocks(ranking.slice(0,16),h+35);h+=70+Math.ceil(Math.min(ranking.length,16)/8)*59;
  }else if(m.topic==='quickselect'){
   const a=s.array||[],lo=s.lo??0,hi=s.hi??a.length-1,scan=s.scan??lo,lt=s.lt??lo,gt=s.gt??hi;
   html=text(330,22,`Опорное значение ${s.pivotValue!==undefined?val(s.pivotValue):'—'} · ранг ${o.k} · позиция ${o.k-1}`);
   html+=blocks(a,42,s.arrayIds,i=>i<lo||i>hi?'#e8e8e8':i<lt?'#b9e6d5':i>=scan&&i<=gt?'#ffffff':i>gt?'#f8d3ac':'#d5d8fa');
   h=55+Math.ceil(a.length/8)*59;html+=text(330,h+20,'< pivot: зелёный · = pivot: фиолетовый · ?: белый · > pivot: оранжевый');
   html+=text(330,h+42,`lo=${lo}, lt=${lt}, scan=${scan}, gt=${gt}, hi=${hi}; серые позиции исключены`);h+=65;
  }else if(m.topic==='heap'){
   const heap=s.heap||[],incoming=s.incoming||s.array?.[s.current],ids=new Set(heap.map(x=>x.id));
   html=text(330,22,`Корень ${f.event.invariantStatus==='recovering'?'(восстанавливаем порядок)':'(текущий порог)'}: ${heap[0]?val(heap[0]):'куча пуста'} · занято ${heap.length}/${o.k}`);
   html+=text(330,46,`Путь восстановления (индексы массива): ${s.path?.join(' → ')||'—'}`);
   html+=blocks(heap,66,null,i=>s.path?.includes(i)?'#f8d3ac':i===0?'#d5d8fa':'#b9e6d5');h=90+Math.ceil(heap.length/8)*59;
   const discarded=s.discarded||(incoming&&!ids.has(incoming.id)&&f.stats.processed>s.current?incoming:null);
   html+=text(330,h+12,`Принят / сохранён: ${[...ids].map(i=>'#'+i).join(', ')||'—'}; отброшен сейчас: ${discarded?val(discarded):'—'}`);h+=40;
  }else if(m.topic==='topk'){
   html=text(330,22,'Общий вход → отбор k пар → упорядоченный ответ');
   const methods=s.methods||{};
   ['sort','quick','heap'].forEach((name,i)=>{const r=methods[name],y=45+i*70;html+=rect(15,y,115,42,name)+arrow(135,y+21,180,y+21)+rect(185,y,450,42,r?r.items.map(x=>`#${x.id}`).join(' · '):'Ещё не исследован',r?'#b9e6d5':'#e6edf2')+text(410,y+59,r?`Отбор ${r.selection_comparisons??r.comparisons}; порядок ${r.ordering_comparisons??0}; слоты ${r.peak_slots}`:'Этапы сопоставимы; один шаг разных методов не означает равную работу.');});h=270;
  }else if(m.topic==='kmeans'){
   const history=s.history||[];html=text(330,20,'Целевая функция после обновления центров');
   const max=Math.max(1,...history.map(x=>x.objective));
   if(history.length){const pts=history.map((x,i)=>`${40+i*570/Math.max(1,history.length-1)},${135-x.objective/max*95}`).join(' ');html+=`<polyline points="${pts}" fill="none" stroke="#4e9c85" stroke-width="3"/>`;history.forEach((x,i)=>{html+=text(40+i*570/Math.max(1,history.length-1),158,`${x.iteration}: ${x.objective.toFixed(2)}`);});}
   html+=text(330,188,`Пустые кластеры: ${(s.empty||[]).join(', ')||'нет'}; их прежние центры сохраняются.`);h=210;
  }else if(m.topic==='reservoir'){
   const n=(s.current??-1)+1,k=o.k,j=s.j;html=text(330,22,`i=${n} · k=${k} · j=${j??'—'} · вероятность включения ${n?Math.min(1,k/n).toFixed(3):'—'}`);
   html+=text(330,47,j===undefined?'Сначала заполняем свободные слоты.':j<k?`j<k: слот ${j} получает текущую позицию.`:'j≥k: текущая позиция не входит в выборку.');
   html+=blocks((s.reservoir||[]).map((score,i)=>({score,id:s.reservoirIds[i]})),65,null,i=>i===j?'#f8d3ac':'#b9e6d5');h=90+Math.ceil((s.reservoir||[]).length/8)*59;
  }else if(m.topic==='external'){
   html=rect(15,20,155,65,`Диск: ${s.runs?.length??0} серий`)+arrow(177,52,232,52)+rect(237,20,190,65,`RAM: ${s.currentSlots??0}/${o.memory}`,'#b9e6d5')+arrow(434,52,484,52)+rect(489,20,150,65,'Диск: выход');
   html+=text(330,110,`Чтений ${f.stats.reads} · записей ${f.stats.writes} · блок ${o.block} записей`);
   html+=text(330,138,`Очередь голов: ${(s.heads||[]).map((x,i)=>`${i}:${x??'—'}`).join(' · ')||'формируем серии'}`);h=160;
  }else if(m.topic==='graph'){
   html=text(330,22,`Бюджет: ${f.stats.distances}/${o.budget} · осталось ${Math.max(0,o.budget-f.stats.distances)}`);
   html+=text(330,48,`Раскрыты: ${(s.expanded||[]).map(i=>'#'+i).join(', ')||'—'}`);
   html+=blocks((s.queue||[]).slice(0,24),70,null,()=> '#d5d8fa');h=100+Math.ceil(Math.min(24,s.queue?.length||0)/8)*59;
   html+=text(330,h+10,`Не обнаружены: ${s.points?.map((_,i)=>i).filter(i=>!(i in (s.scored||{}))).join(', ')}`);h+=40;
  }else if(m.topic==='pipeline'){
   const stages=[{stage:'Полная база',ids:s.points.map((_,i)=>i)},...(s.stages||[])];
   stages.forEach((stage,i)=>{const ids=stage.ids||[],lost=(s.oracle||[]).filter(x=>!ids.includes(x.id)).map(x=>x.id);html+=rect(15,15+i*78,630,50,`${stage.stage}: ${ids.map(id=>'#'+id).join(' · ')||'пусто'}`,i?'#b9e6d5':'#e6edf2');if(lost.length)html+=text(330,81+i*78,`Потерянные эталонные индексы: ${lost.join(', ')}`);});h=stages.length*78+25;
  }
  return {html,height:h};
 }
 function reconcile(svg,content){
  const temp=document.createElementNS('http://www.w3.org/2000/svg','svg');temp.innerHTML=content;
  const old=new Map([...svg.querySelectorAll('[data-key]')].map(n=>[n.dataset.key,n]));
  for(const node of temp.querySelectorAll('[data-key]')){
   const original=old.get(node.dataset.key);if(!original)continue;
   const from=original.querySelector('rect,circle'),to=node.querySelector('rect,circle');
   if(!from||!to)continue;const dx=Number(from.getAttribute(from.tagName==='circle'?'cx':'x'))-Number(to.getAttribute(to.tagName==='circle'?'cx':'x')),dy=Number(from.getAttribute(from.tagName==='circle'?'cy':'y'))-Number(to.getAttribute(to.tagName==='circle'?'cy':'y'));original.getAnimations().forEach(a=>a.cancel());
   original.innerHTML=node.innerHTML;node.replaceWith(original);
   if((dx||dy)&&!matchMedia('(prefers-reduced-motion: reduce)').matches)original.animate([{transform:`translate(${dx}px,${dy}px)`},{transform:'translate(0,0)'}],{duration:230});
  }
  svg.replaceChildren(...temp.childNodes);
 }
 window.CourseVisuals={extra,reconcile};
})();
