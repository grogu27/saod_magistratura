/* Детерминированные учебные трассировки. Работает без сервера и библиотек. */
(function(root) {
  'use strict';
  const clone = x => JSON.parse(JSON.stringify(x));
  class RNG {
    constructor(seed=42) { this.state = seed >>> 0; }
    random() { this.state = (Math.imul(1664525, this.state)+1013904223)>>>0; return this.state/4294967296; }
    index(n) { return Math.floor(this.random()*n); }
  }
  const integer = (v, name, low, high=Infinity) => { if(!Number.isInteger(v)||v<low||v>high) throw Error(`${name}: целое от ${low} до ${high===Infinity?'∞':high}`); };
  function numbers(a) { if(!Array.isArray(a)||!a.every(x=>typeof x==='number'&&Number.isFinite(x))) throw Error('Требуется массив конечных чисел'); }
  function vectors(points,q) {
    if(!Array.isArray(points)||!points.length||!Array.isArray(points[0])||!points[0].length) throw Error('Нужна непустая матрица векторов');
    points.forEach(p=>{numbers(p);if(p.length!==points[0].length)throw Error('Размерности не совпадают');});
    if(q!==undefined){numbers(q);if(q.length!==points[0].length)throw Error('Размерность запроса не совпадает');}
  }
  function distance(a,b,metric='l2',normalize=false) {
    vectors([a],b);
    if(metric!=='l2'&&metric!=='cosine')throw Error('Неизвестная метрика');
    if(metric==='cosine'||normalize) {
      const unit=v=>{let scale=0;for(const x of v)scale=Math.max(scale,Math.abs(x));
        if(!scale)throw Error('Нулевой вектор нельзя нормализовать или использовать с cosine');
        const scaled=v.map(x=>x/scale),norm=Math.sqrt(scaled.reduce((sum,x)=>sum+x*x,0));
        return scaled.map(x=>x/norm);};
      a=unit(a);b=unit(b);
    }
    const v=metric==='l2'?a.reduce((s,x,i)=>s+(x-b[i])**2,0):1-Math.max(-1,Math.min(1,a.reduce((s,x,i)=>s+x*b[i],0)));
    if(!Number.isFinite(v))throw Error('Переполнение расстояния: уменьшите масштаб признаков');
    return v;
  }
  const cmp=(a,b)=>typeof a==='number'?(a<b?-1:a>b?1:0):(a.score<b.score?-1:a.score>b.score?1:a.id-b.id);
  const ranked=(scores)=>scores.map((score,id)=>({score,id}));
  const question=(prompt,choices,answer,feedback)=>({prompt,choices,answer,feedback});
  function context(kind) {
    const frames=[], stats={comparisons:0,distances:0,coordinate_terms:0,peak_slots:0,reads:0,writes:0,processed:0};
    return {frames,stats,pseudocode:null,emit(message,state={},q=null,event={}){frames.push(clone({kind,message,state,stats,question:q,event:{...event,pseudocode:this.pseudocode}}));}};
  }
  function mergeSort(a,ctx=null) {
    let comparisons=0;
    function rec(v){if(v.length<2)return v.slice();let m=Math.floor(v.length/2),l=rec(v.slice(0,m)),r=rec(v.slice(m)),o=[],i=0,j=0;
      while(i<l.length&&j<r.length){comparisons++;if(cmp(l[i],r[j])<=0)o.push(l[i++]);else o.push(r[j++]);}const result=o.concat(l.slice(i),r.slice(j));if(ctx){ctx.stats.comparisons=comparisons;ctx.stats.peak_slots=2*a.length;ctx.emit('Слили два упорядоченных фрагмента.',{array:result,mergeLeft:l,mergeRight:r},null,{action:'merge',codeLine:1});}return result;}
    return {items:rec(a),comparisons,peak_slots:2*a.length};
  }
  function select(a,rank,seed=42,pivot='random',ctx=null) {
    a=a.slice();let arrayIds=a.map((v,i)=>v?.id??i);integer(rank,'Ранг',1,a.length);if(!['first','middle','random'].includes(pivot))throw Error('Неизвестная стратегия опорного элемента');
    let lo=0,hi=a.length-1,comparisons=0,partitions=0;const target=rank-1,rng=new RNG(seed);
    while(lo<=hi){let p=pivot==='first'?lo:pivot==='middle'?Math.floor((lo+hi)/2):lo+rng.index(hi-lo+1),v=a[p],lt=lo,i=lo,gt=hi;
      if(ctx)ctx.emit(`Опорный элемент ${typeof v==='number'?v:v.score}; активная область ${lo}…${hi}.`,{array:a,arrayIds,lo,hi,pivot:p,pivotValue:v,target},null,{action:'pivot',codeLine:2});
      while(i<=gt){let moves=[];comparisons++;if(cmp(a[i],v)<0){moves=[{id:arrayIds[lt],from:lt,to:i},{id:arrayIds[i],from:i,to:lt}];[a[lt],a[i]]=[a[i],a[lt]];[arrayIds[lt],arrayIds[i]]=[arrayIds[i],arrayIds[lt]];lt++;i++;}else{comparisons++;if(cmp(a[i],v)>0){moves=[{id:arrayIds[i],from:i,to:gt},{id:arrayIds[gt],from:gt,to:i}];[a[i],a[gt]]=[a[gt],a[i]];[arrayIds[i],arrayIds[gt]]=[arrayIds[gt],arrayIds[i]];gt--;}else i++;}
        if(ctx){ctx.stats.comparisons=comparisons;ctx.stats.peak_slots=a.length;ctx.emit('Разбиение: слева < pivot, затем = pivot; справа > pivot. Непроверенная область сужается.',{array:a,arrayIds,lo,hi,lt,gt,scan:i,pivotValue:v,current:Math.min(i,hi),target},null,{action:moves.length?'swap':'compare',moves,codeLine:3,invariant:'partition'});}}
      partitions++;const direction=target<lt?'left':target>gt?'right':'equal';
      if(ctx)ctx.emit(`Равные опорному занимают позиции ${lt}…${gt}. Искомая позиция ${target}.`,{array:a,arrayIds,lo,hi,lt,gt,scan:gt+1,pivotValue:v,target},question('Где продолжить поиск?',{left:'Слева',equal:'Ответ в равной части',right:'Справа'},direction,'Сравните позицию rank−1 с границами равной части.'),{codeLine:4});
      if(target<lt)hi=lt-1;else if(target>gt)lo=gt+1;else return {value:a[target],array:a,arrayIds,comparisons,partitions,peak_slots:a.length};
    }
  }
  function heapSelect(scores,k,ctx=null,sourceIds=null) {
    integer(k,'k',0);let heap=[],comparisons=0,replacements=0;
    for(let id=0;id<scores.length;id++){
      const item={score:scores[id],id:sourceIds?sourceIds[id]:id};let decision=k===0?'skip':heap.length<k?'add':cmp(item,heap[0])<0?'replace':'skip';
      if(ctx)ctx.emit(`Поступает #${id}: ${item.score}. При равенстве хуже больший исходный индекс.`,{array:ranked(scores),heap,incoming:item,current:id},question('Что делать с кандидатом?',{add:'Добавить в свободный слот',replace:'Заменить корень',skip:'Отбросить'},decision,'Если куча заполнена, сравните кандидата с худшей парой в корне.'),{codeLine:1});
      if(decision==='add'){
        heap.push(item);if(ctx){ctx.stats.peak_slots=heap.length;ctx.stats.comparisons=comparisons;}if(ctx)ctx.emit('Добавили в свободный слот; проверим путь к корню.',{array:ranked(scores),heap,current:id,path:[heap.length-1]},null,{action:'insert',codeLine:2});let i=heap.length-1;
        while(i){let parent=Math.floor((i-1)/2);comparisons++;if(cmp(heap[parent],heap[i])>=0)break;let old=i;[heap[parent],heap[i]]=[heap[i],heap[parent]];i=parent;
          if(ctx){ctx.stats.comparisons=comparisons;ctx.stats.peak_slots=heap.length;ctx.emit('Поднимаем элемент: восстанавливаем максимальную кучу.',{array:ranked(scores),heap,current:id,path:[old,i]},null,{action:'sift-up',codeLine:2});}}
      }else if(k&&heap.length===k){comparisons++;if(decision==='replace'){
        replacements++;const discarded=heap[0];heap[0]=item;if(ctx){ctx.stats.peak_slots=heap.length;ctx.stats.comparisons=comparisons;}if(ctx)ctx.emit('Заменили худшего кандидата; проверим порядок дерева.',{array:ranked(scores),heap,current:id,discarded,path:[0]},null,{action:'replace-root',codeLine:3});let i=0;
        while(2*i+1<heap.length){let child=2*i+1;if(child+1<heap.length){comparisons++;if(cmp(heap[child+1],heap[child])>0)child++;}comparisons++;if(cmp(heap[i],heap[child])>=0)break;let old=i;[heap[i],heap[child]]=[heap[child],heap[i]];i=child;
          if(ctx){ctx.stats.comparisons=comparisons;ctx.stats.peak_slots=heap.length;ctx.emit('Опускаем корень: больший ребёнок поднимается вверх.',{array:ranked(scores),heap,current:id,path:[old,i]},null,{action:'sift-down',codeLine:3});}}
      }}
      if(ctx){ctx.stats.comparisons=comparisons;ctx.stats.peak_slots=heap.length;ctx.stats.processed=id+1;ctx.emit(`${decision==='skip'?'Отбросили':decision==='add'?'Добавили':'Заменили'}. ${heap.length?'Инвариант восстановлен; максимум в корне.':'При k=0 куча остаётся пустой.'}`,{array:ranked(scores),heap,current:id,threshold:heap[0]?.score},null,{action:decision,codeLine:decision==='add'?2:decision==='replace'?3:4});}
    }
    const ordered=mergeSort(heap);
    return {items:ordered.items,heap,comparisons,replacements,peak_slots:heap.length,ordering_comparisons:ordered.comparisons,selection_comparisons:comparisons};
  }
  function topk(scores,k,method='heap',seed=42,pivot='random',sourceIds=null) {
    numbers(scores);integer(k,'k',0,scores.length);if(!['sort','quick','heap'].includes(method))throw Error('Неизвестный метод top-k');
    if(sourceIds!==null){if(!Array.isArray(sourceIds)||sourceIds.length!==scores.length||new Set(sourceIds).size!==sourceIds.length)throw Error('Нужен уникальный исходный индекс для каждой оценки');sourceIds.forEach(id=>integer(id,'Исходный индекс',0));}
    if(!k)return {items:[],comparisons:0,peak_slots:0};
    if(method==='heap'){const r=heapSelect(scores,k,null,sourceIds);r.peak_slots=3*r.heap.length;return r;}
    const pairs=scores.map((score,id)=>({score,id:sourceIds?sourceIds[id]:id}));
    if(method==='sort'){const r=mergeSort(pairs);r.items=r.items.slice(0,k);r.selection_comparisons=r.comparisons;r.ordering_comparisons=0;return r;}
    const r=select(pairs,k,seed,pivot),tail=mergeSort(r.array.slice(0,k));return {items:tail.items,comparisons:r.comparisons,selection_comparisons:r.comparisons,ordering_comparisons:tail.comparisons,peak_slots:scores.length+2*k};
  }
  function kmeans(points,k,seed=42,initial=null,maxIter=30,ctx=null) {
    vectors(points);integer(k,'Число кластеров',1,points.length);integer(maxIter,'Лимит итераций',1,100);
    let centers;const rng=new RNG(seed),ids=points.map((_,i)=>i);
    if(initial){vectors(initial,points[0]);if(initial.length!==k)throw Error('Число центров должно совпадать с k');centers=clone(initial);}else{for(let i=0;i<k;i++){let j=i+rng.index(ids.length-i);[ids[i],ids[j]]=[ids[j],ids[i]];}centers=ids.slice(0,k).map(i=>points[i].slice());}
    let history=[],labels=[],distances=0,converged=false;
    if(ctx)ctx.emit('Начальные центры. Цвет обозначает кластер, первые две координаты — только проекцию.',{points,centers},null,{codeLine:0});
    for(let t=0;t<maxIter;t++){
      const first=centers.map(c=>distance(points[0],c)),correct=first.indexOf(Math.min(...first));
      if(ctx)ctx.emit('Перед назначением: сравните расстояния первого объекта до центров.',{points,centers,distancesToCenters:first},question('В какой кластер попадёт объект #0?',Object.fromEntries(centers.map((_,i)=>[String(i),`Кластер ${i}`])),String(correct),'Выбираем минимальное расстояние; при равенстве меньший номер центра.'),{codeLine:2});
      labels=points.map(p=>{const ds=centers.map(c=>distance(p,c));return ds.indexOf(Math.min(...ds));});distances+=points.length*k;
      if(ctx){ctx.stats.distances=distances;ctx.emit(`Итерация ${t+1}: назначение ближайшему центру.`,{points,centers,labels},null,{action:'assign',codeLine:2});}
      const empty=[],newCenters=centers.map((c,j)=>{let members=points.filter((_,i)=>labels[i]===j);if(!members.length){empty.push(j);return c.slice();}return c.map((_,d)=>members.reduce((s,p)=>s+p[d],0)/members.length);});
      const objective=points.reduce((s,p,i)=>s+distance(p,newCenters[labels[i]]),0);distances+=points.length;
      history.push({iteration:t+1,previousCenters:clone(centers),centers:clone(newCenters),labels:labels.slice(),objective,empty});
      const previousCenters=clone(centers);converged=JSON.stringify(newCenters)===JSON.stringify(centers);centers=newCenters;
      if(ctx){ctx.stats.distances=distances;ctx.stats.peak_slots=points.length+k*points[0].length;ctx.emit(`Центры обновлены. SSE=${objective.toFixed(4)}.${empty.length?' Пустые кластеры '+empty.join(', ')+': сохраняем прежний центр.':''}`,{points,centers,previousCenters:history.length>1?history[history.length-2].centers:history[0]?.previousCenters||initial,labels,objective,history,empty:history.at(-1)?.empty||[]},null,{action:'update-centers',codeLine:3});}
      if(converged)break;
    }
    labels=points.map(p=>{const ds=centers.map(c=>distance(p,c));return ds.indexOf(Math.min(...ds));});distances+=points.length*k;
    const objective=points.reduce((s,p,i)=>s+distance(p,centers[labels[i]]),0);distances+=points.length;
    if(ctx){ctx.stats.distances=distances;ctx.emit(converged?'Центры перестали меняться. Это локальное решение, не гарантия глобального минимума.':'Достигнут лимит итераций: назначения пересчитаны для последних центров.',{points,centers,previousCenters:history.length>1?history[history.length-2].centers:history[0]?.previousCenters||initial,labels,objective,history,empty:history.at(-1)?.empty||[]},null,{action:'finish',codeLine:5});}
    return {centers,labels,history,objective,converged,distances};
  }
  function reservoir(stream,k=3,seed=42,ctx=null) {
    integer(k,'Размер резервуара',0);const rng=new RNG(seed),sample=[],sampleIds=[];
    stream.forEach((value,i)=>{let j=i<k?i:k?rng.index(i+1):i;const decision=i<k?'add':j<k?'replace':'skip';
      if(ctx)ctx.emit(`Элемент #${i}, i=${i+1}.${i>=k&&k?` Случайный индекс j=${j} из 0…${i}.`:''}`,{array:stream,reservoir:sample,reservoirIds:sampleIds,current:i,j,k},question('Как изменится резервуар?',{add:'Заполнить свободный слот',replace:'Заменить слот j',skip:'Не включать'},decision,'После заполнения заменяем только при j < k; вероятность включения k/i.'),{codeLine:i<k?0:2});
      if(i<k){sample.push(value);sampleIds.push(i);}else if(j<k){sample[j]=value;sampleIds[j]=i;}
      if(ctx){ctx.stats.peak_slots=sample.length;ctx.stats.processed=i+1;ctx.emit(`Обработано ${i+1}. Вероятность включения каждого из них: ${Math.min(1,k/(i+1)).toFixed(3)}.`,{array:stream,reservoir:sample,reservoirIds:sampleIds,current:i,j,k},null,{action:decision,codeLine:decision==='add'?0:3});}
    });return {sample,sampleIds,processed:stream.length,peak_slots:sample.length};
  }
  function graphSearch(points,q,edges,start=0,budget=8,k=3,ctx=null,allowed=null) {
    vectors(points,q);integer(start,'Старт',0,points.length-1);integer(budget,'Бюджет расстояний',0);integer(k,'k',0,points.length);
    if(!Array.isArray(edges)||edges.length!==points.length)throw Error('Нужен список соседей для каждой вершины');
    edges.forEach(row=>{if(!Array.isArray(row))throw Error('Соседи — массив индексов');row.forEach(v=>integer(v,'Сосед',0,points.length-1));});
    const permitted=new Set(allowed||points.map((_,i)=>i)),scored={},expanded=[],queue=[];let peak=0;
    function discover(v){if(!permitted.has(v)||v in scored||Object.keys(scored).length>=budget)return;scored[v]=distance(points[v],q);queue.push({score:scored[v],id:v});queue.sort(cmp);peak=Math.max(peak,Object.keys(scored).length+queue.length+expanded.length);if(ctx){ctx.stats.distances=Object.keys(scored).length;ctx.stats.peak_slots=peak;ctx.emit(`Вычислили расстояние до #${v}: ${scored[v].toFixed(3)}. Бюджет учитывает обнаруженные вершины.`,{points,query:q,edges,scored,expanded,queue,current:v},null,{action:'discover',codeLine:Object.keys(scored).length===1?0:4});}}
    if(budget)discover(start);
    while(queue.length){const next=queue[0];if(ctx)ctx.emit('Извлекаем ближайшую из обнаруженных вершин.',{points,query:q,edges,scored,expanded,queue},question('Какую вершину развернуть?',Object.fromEntries(queue.slice(0,8).map(v=>[String(v.id),`#${v.id}: ${v.score.toFixed(3)}`])),String(next.id),'Фронт поиска — очередь с приоритетом по расстоянию.'),{codeLine:2});
      queue.shift();expanded.push(next.id);edges[next.id].forEach(discover);
    }
    const items=Object.entries(scored).map(([id,score])=>({id:Number(id),score})).sort(cmp).slice(0,k),oracle=ranked(points.map(p=>distance(p,q))).sort(cmp).slice(0,k),truth=new Set(oracle.map(x=>x.id));
    const recall=k?items.filter(x=>truth.has(x.id)).length/k:1;
    if(ctx)ctx.emit(`Поиск завершён. Recall@${k}=${recall.toFixed(3)}. Эталон требует ещё ${points.length} расстояний и считается отдельно.`,{points,query:q,edges,scored,expanded,queue,items,oracle,recall},null,{action:'finish',codeLine:5});
    return {items,oracle,recall,scored,expanded,distances:Object.keys(scored).length,oracle_distances:points.length,peak_slots:peak};
  }
  function externalSim(values,memory=12,block=2,ctx=null) {
    integer(block,'Размер блока',1);integer(memory,'Слоты памяти',3*block);const fanIn=Math.floor(memory/block)-1;
    let runs=[],reads=0,writes=0,passes=1,peak=0;
    for(let i=0;i<values.length;i+=memory){let chunk=values.slice(i,i+memory);reads=Math.ceil((i+chunk.length)/block);peak=Math.max(peak,chunk.length);chunk.sort((a,b)=>a-b);runs.push(chunk);writes+=Math.ceil(chunk.length/block);
      if(ctx){Object.assign(ctx.stats,{reads,writes,peak_slots:peak});ctx.emit(`Серия ${runs.length}: отсортировали до ${memory} записей в RAM и записали на диск.`,{array:values,runs,memory,block,fanIn,passes,current:i},null,{action:'write-run',codeLine:1});}}
    while(runs.length>1){let next=[];
      for(let i=0;i<runs.length;i+=fanIn){let group=runs.slice(i,i+fanIn),positions=group.map(()=>0),buffers=group.map(()=>[]),heads=group.map(()=>null),output=[],merged=[];
        const count=()=>buffers.reduce((s,b)=>s+b.length,0)+heads.filter(x=>x!==null).length+output.length;
        function ioFrame(message,q=null){if(ctx){Object.assign(ctx.stats,{reads,writes,peak_slots:peak});ctx.emit(message,{array:values,runs:group,buffers,heads,output,memory,block,fanIn,passes:passes+1,currentSlots:count()},q,{action:'buffer-io',codeLine:4});}}
        function take(j){if(!buffers[j].length){buffers[j]=group[j].slice(positions[j],positions[j]+block);positions[j]+=buffers[j].length;if(buffers[j].length){reads++;peak=Math.max(peak,count());ioFrame(`Прочитали блок входа ${j}; в RAM ${count()} записей.`);}}return buffers[j].length?buffers[j].shift():null;}
        group.forEach((_,j)=>heads[j]=take(j));
        while(heads.some(x=>x!==null)){let winner=-1;heads.forEach((v,j)=>{if(v!==null&&(winner<0||v<heads[winner]))winner=j;});ioFrame('Головы очереди: выберите минимальную запись следующей в выход.',question('Из какой серии взять следующий элемент?',Object.fromEntries(heads.map((v,j)=>[String(j),v===null?'':`Серия ${j}: ${v}`]).filter(([,v])=>v)),String(winner),'Выбирается минимальная доступная голова. При равенстве — первая серия.'));let v=heads[winner];heads[winner]=null;output.push(v);merged.push(v);peak=Math.max(peak,count());
          if(output.length===block){writes++;output=[];ioFrame('Выходной блок заполнен: записали на диск, освободили буфер.');}heads[winner]=take(winner);
        }
        if(output.length)writes++;next.push(merged);
        if(ctx){Object.assign(ctx.stats,{reads,writes,peak_slots:peak});ctx.emit(`Слили ${group.length} серий. Читаем блоками ${block}; максимум ${peak} слотов при бюджете ${memory}.`,{array:values,runs:next.concat(runs.slice(i+fanIn)),memory,block,fanIn,passes:passes+1},question('Что ограничивает число одновременно сливаемых серий?',{memory:'Входные буферы и выходной буфер',n:'Только длина файла'},'memory','fan-in = floor(M/B) − 1: один блок резервируется под выход.'),{codeLine:4});}
      }runs=next;passes++;
    }
    return {items:runs[0]||[],reads,writes,passes,peak_slots:peak,fan_in:fanIn,records:values.length};
  }
  function buildTrace(topic,data,options={}) {
    const o={k:3,seed:42,pivot:'random',metric:'l2',normalize:false,memory:12,block:2,start:0,budget:8,maxIter:30,sampleSize:8,clusters:2,prefilter:false,search:'exact',method:'heap',...options};
    integer(o.seed,'Seed',0,4294967295);const c=context(topic);let result;
    if(topic==='intro'&&(!Array.isArray(data)||data.some(x=>!Number.isSafeInteger(x))||data.reduce((sum,x)=>sum+Math.abs(x),0)>Number.MAX_SAFE_INTEGER))throw Error('Диагностика: нужны целые числа с суммой модулей не более 2⁵³−1.');
    if(['intro','quickselect','heap','topk','reservoir','external'].includes(topic)){numbers(data);if(!data.length&&['quickselect'].includes(topic))throw Error('Нужен непустой массив');if(data.length>256)throw Error('Для анимации используйте не более 256 элементов; большие входы исследуйте в notebook.');}
    if(['vectors','kmeans','graph','pipeline'].includes(topic)){vectors(data.points,data.query);if(data.points.length>100)throw Error('Для анимации используйте не более 100 объектов.');}
    c.emit('Исходное состояние. Сначала сделайте прогноз, затем запустите шаги.',Array.isArray(data)?{array:data}:{...data});
    if(topic==='intro'){let sum=0;data.forEach((v,i)=>{const next=sum+v;c.emit(`Сумма пока ${sum}; следующий элемент ${v}.`,{array:data,current:i,sum},question('Какой будет сумма после следующего шага?',{correct:String(next),above:String(next+1),below:String(next-1)},'correct','Прибавьте входящий элемент к аккумулятору ровно один раз.'),{codeLine:2});sum=next;c.stats.processed=i+1;c.stats.peak_slots=1;c.emit(`Посмотрели элемент ${i}: ${v}; сумма=${sum}. Один аккумулятор, вход хранится отдельно.`,{array:data,current:i,sum},null,{action:'accumulate',codeLine:2});});result={sum,processed:data.length,peak_slots:1};}
    else if(topic==='quickselect'){numbers(data);result=select(data,o.k,o.seed,o.pivot,c);c.emit(`Элемент ранга ${o.k}: ${result.value}. Остальной массив не обязан быть отсортирован.`,{array:result.array,arrayIds:result.arrayIds,target:o.k-1},null,{action:'finish',codeLine:4});}
    else if(topic==='heap'){integer(o.k,'k',0);result=heapSelect(data,o.k,c);c.emit('Готово: внутри куча, а для отчёта кандидаты упорядочены отдельно.',{array:ranked(data),heap:result.heap,items:result.items},null,{action:'finish',codeLine:5});}
    else if(topic==='topk'){const detail=o.detailMethod||'heap';c.emit('Подробный просмотр выбранного метода: '+detail,{array:ranked(data)},null,{action:'initial',codeLine:0});if(o.k){c.pseudocode=detail==='heap'?['если k=0: пустой ответ','для очередного кандидата:','если размер < k: добавить, sift_up','иначе если лучше корня: заменить, sift_down','иначе отбросить','упорядочить выбранные пары']:detail==='quick'?['target ← rank − 1','пока активная область не пуста:','выбрать pivot','разделить область на <, =, >','оставить часть с target либо вернуть ответ']:['разделить массив пополам','слить упорядоченные части','вернуть упорядоченный массив'];if(detail==='heap')heapSelect(data,o.k,c);else if(detail==='quick')select(ranked(data),o.k,o.seed,o.pivot,c);else mergeSort(ranked(data),c);}c.pseudocode=null;result={methods:{}};c.emit('Постановка важнее одного замера. Все методы должны вернуть одинаковые пары.',{array:ranked(data)},question('Какой метод может поддерживать top-k потока в O(k) рабочих записей?',{sort:'Полная сортировка массива',quick:'Разбиение всего массива',heap:'Bounded heap'},'heap','Куча обновляется по одному кандидату и не хранит все оценки.'),{codeLine:2});for(const method of ['sort','quick','heap']){let r=topk(data,o.k,method,o.seed,o.pivot);result.methods[method]=r;Object.assign(c.stats,{comparisons:r.comparisons,peak_slots:r.peak_slots});c.emit(`Метод ${method}: ${r.comparisons} сравнений селекции. Выход упорядочен; для heap финальное упорядочивание считается отдельно.`,{array:ranked(data),items:r.items,methods:result.methods},null,{action:'compare-methods',codeLine:3});}}
    else if(topic==='vectors'){if(!Array.isArray(data.query))throw Error('Укажите query — вектор запроса');integer(o.k,'k',0,data.points.length);let scores=[];data.points.forEach((p,i)=>{const value=distance(p,data.query,o.metric,o.normalize);c.emit(`Объект #${i}: оцените расстояние до запроса по всем координатам.`,{...data,scores,current:i,metric:o.metric,normalize:o.normalize},question('Какое значение получится (округление до 4 знаков)?',{correct:value.toFixed(4),above:(value+1).toFixed(4),other:(value/2+.1234).toFixed(4)},'correct','Используйте все координаты и выбранную метрику, учитывая нормализацию.'),{codeLine:1});scores.push(value);c.stats.distances++;c.stats.coordinate_terms+=p.length;c.stats.peak_slots=scores.length;c.emit(`Объект #${i}: расстояние в ${p.length} измерениях = ${scores[i].toFixed(4)}.`,{...data,scores,current:i,metric:o.metric,normalize:o.normalize},null,{action:'distance',codeLine:1});});let r=topk(scores,o.k,o.method,o.seed);result={...r,scores,distances:scores.length,coordinate_terms:c.stats.coordinate_terms};c.stats.comparisons=r.comparisons;c.stats.peak_slots+=r.peak_slots;c.emit('Полный перебор завершён. L2 отображается без квадратного корня: порядок тот же.',{...data,scores,items:r.items},null,{action:'finish',codeLine:2});}
    else if(topic==='kmeans'){let points=data.points;if(o.scale!==undefined){if(!Number.isFinite(o.scale)||o.scale<=0)throw Error('Масштаб положительный');points=points.map(p=>p.map((v,j)=>j===0?v*o.scale:v));}result=kmeans(points,o.k,o.seed,data.centers||null,o.maxIter,c);}
    else if(topic==='reservoir')result=reservoir(data,o.k,o.seed,c);
    else if(topic==='external'){result=externalSim(data,o.memory,o.block,c);Object.assign(c.stats,{reads:result.reads,writes:result.writes,peak_slots:result.peak_slots});c.emit(`Готово. Проходов: ${result.passes}; чтений блоков: ${result.reads}, записей: ${result.writes}.`,{array:result.items,runs:[result.items],memory:o.memory,block:o.block,passes:result.passes},null,{action:'finish',codeLine:5});}
    else if(topic==='graph')result=graphSearch(data.points,data.query,data.edges,o.start,o.budget,o.k,c);
    else if(topic==='pipeline'){
      integer(o.k,'k',0,data.points.length);integer(o.sampleSize,'Размер выборки',1,data.points.length);let ids=reservoir(data.points.map((_,i)=>i),o.sampleSize,o.seed).sample;
      const stages=[{stage:'sampling',candidates:ids.length,cost:data.points.length,unit:'элементы потока',ids:ids.slice()}];let memoryModel=ids.length;c.stats.peak_slots=memoryModel;c.emit('Стадия 1: воспроизводимая выборка кандидатов. Она может исключить ближайшего соседа.',{...data,selected:ids,candidateHistory:stages.map(x=>x.ids),stages},question('Если истинный сосед исключён из выборки, увеличенный бюджет финального поиска…',{recover:'Гарантированно восстановит его',lost:'Не вернёт уже исключённый объект'},'lost','Дальнейшие стадии работают только с оставшимися кандидатами.'),{codeLine:0});
      let setupDistances=0;
      if(o.prefilter){integer(o.clusters,'Кластеры',1,ids.length);memoryModel=Math.max(memoryModel,2*ids.length+o.clusters*data.points[0].length);const km=kmeans(ids.map(i=>data.points[i]),o.clusters,o.seed,null,o.maxIter),ds=km.centers.map(x=>distance(x,data.query)),best=ds.indexOf(Math.min(...ds));setupDistances=km.distances+o.clusters;ids=ids.filter((_,j)=>km.labels[j]===best);stages.push({stage:'cluster filter',candidates:ids.length,cost:setupDistances,unit:'расстояния подготовки',ids:ids.slice()});c.stats.peak_slots=memoryModel;c.emit('Стадия 2: оставили ближайший кластер. Качество оцениваем относительно полной исходной базы.',{...data,selected:ids,candidateHistory:stages.map(x=>x.ids),stages},null,{codeLine:1});}
      let items,queryDistances,selectionComparisons=0;
      if(o.search==='graph'){let start=ids.includes(o.start)?o.start:(ids[0]??o.start);let r=graphSearch(data.points,data.query,data.edges,start,o.budget,o.k,null,ids);items=r.items;queryDistances=r.distances;memoryModel=Math.max(memoryModel,ids.length+r.peak_slots);}else{let scores=ids.map(i=>distance(data.points[i],data.query)),r=topk(scores,Math.min(o.k,scores.length),o.method,o.seed,'random',ids);items=r.items;queryDistances=scores.length;selectionComparisons=r.comparisons;memoryModel=Math.max(memoryModel,2*ids.length+r.peak_slots);}
      const oracle=ranked(data.points.map(p=>distance(p,data.query))).sort(cmp).slice(0,o.k),truth=new Set(oracle.map(x=>x.id)),recall=o.k?items.filter(x=>truth.has(x.id)).length/o.k:1;
      stages.push({stage:o.search,candidates:items.length,cost:queryDistances,unit:'расстояния запроса',ids:items.map(x=>x.id)});c.stats.distances=queryDistances;c.stats.comparisons=selectionComparisons;c.stats.peak_slots=memoryModel;
      result={items,oracle,recall,stages,query_distances:queryDistances,setup_distances:setupDistances,fit_distances:setupDistances-(o.prefilter?o.clusters:0),routing_distances:o.prefilter?o.clusters:0,oracle_distances:data.points.length,candidate_ids:ids,selection_comparisons:selectionComparisons,working_memory_model_slots:memoryModel,input_coordinate_slots:data.points.length*data.points[0].length};c.emit(`Конвейер: Recall@${o.k}=${recall.toFixed(3)}; ${queryDistances} расстояний запроса. Подготовка и эталон учтены отдельно.`,{...data,items,oracle,selected:ids,stages,recall},null,{action:'finish',codeLine:5});
    }else throw Error('Неизвестная тема');
    for(let i=0;i<c.frames.length;i++){
      const f=c.frames[i],previous=c.frames[i-1],s=f.state;
      const heapOK=!s.heap||s.heap.every((x,j)=>!j||cmp(s.heap[Math.floor((j-1)/2)],x)>=0);
      const ids=s.arrayIds||s.array?.map((x,j)=>x?.id??j)||s.points?.map((_,j)=>j)||[];
      const line=null;f.event={action:f.question?'predict':i===0?'initial':'observe',codeLine:line,...f.event,
        semanticStep:f.event.action|| (f.question?'predict':i===0?'initial':'observe'),
        affectedIds:s.current!==undefined?[ids[s.current]??s.current]:[],
        activeRange:s.lo!==undefined?[s.lo,s.hi]:null,
        invariantStatus:heapOK?'holds':'recovering',
        delta:Object.fromEntries(Object.keys(f.stats).map(k=>[k,f.stats[k]-(previous?.stats[k]||0)]))};
    }
    return {topic,input:clone(data),options:o,frames:c.frames,result};
  }
  function samplingFrequencies(n,k,trials=1000,seed=42) {integer(n,'N',1,1000);integer(k,'k',0,n);integer(trials,'Повторы',1,10000);const counts=Array(n).fill(0),rng=new RNG(seed);for(let t=0;t<trials;t++){const trialSeed=Math.floor(rng.random()*4294967296);reservoir(Array.from({length:n},(_,i)=>i),k,trialSeed).sample.forEach(i=>counts[i]++);}return {counts,frequencies:counts.map(x=>x/trials),expected:k/n,trials,seed};}
  const api={RNG,distance,mergeSort,select,topk,heapSelect,kmeans,reservoir,graphSearch,externalSim,buildTrace,samplingFrequencies};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.AlgoLab=api;
})(typeof globalThis!=='undefined'?globalThis:this);
