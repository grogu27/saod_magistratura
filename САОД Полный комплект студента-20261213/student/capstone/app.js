(function(){
  "use strict";
  const moduleId="05-ann", base=window.ANN_DATA, api=window.ANN, store=window.LearningState;
  const $=id=>document.getElementById(id);
  const el=id=>$(id).value;
  let cursor=0, measured, rows=[], activeData, query, restoring=true, pending=Promise.resolve(), revision=0;
  const options=(select,values)=>$(select).replaceChildren(...values.map(v=>new Option(String(v),String(v))));
  function tableRow(parent, values) {
    const row=parent.insertRow();
    values.forEach(v=>{row.insertCell().textContent=v;});
  }
  function choices() {
    activeData=el("mode")==="main"?base:base.control;
    options("query",activeData.queries.map(q=>q.id));
    options("width",activeData===base?base.widths:[1,3]);
  }
  function trace() {
    query=activeData.queries.find(q=>q.id===el("query"));
    const method=el("method"), width=Number(el("width")), k=activeData===base?base.k:1;
    measured=api.search(activeData,query.vector,method,width,k);
    $("width-name").textContent=method==="HNSW"?"Ширина efSearch":"Ширина Lsearch";
    $("setup").textContent="Набор "+activeData.id+". Запрос "+query.id+" = ["+query.vector.join(", ")+"], k = "+k+
      ". Стартовая вершина "+activeData.indexes[method].entry+". "+(method==="HNSW"
      ?"На верхних слоях ef = 1. Выбранная ширина действует на слое 0."
      :"Раскрывается ближайшая необработанная вершина из сохранённого списка.");
    cursor=Math.max(0,Math.min(cursor,measured.trace.length-1));
    renderStep();
  }
  function renderStep() {
    const state=measured.trace[cursor], atEnd=cursor===measured.trace.length-1, method=el("method");
    const graph=method==="HNSW"?activeData.indexes.HNSW.layers[state.level]:activeData.indexes.Vamana.neighbors;
    const distance=id=>api.distance2(activeData.points[id],query.vector);
    const describe=ids=>ids.map(id=>id+" ["+distance(id)+"]").join(", ") || "∅";
    $("step-count").textContent="Шаг "+(cursor+1)+" / "+measured.trace.length;
    const actions={
      start:"Вход в слой через вершину "+state.current,
      expand:"Раскрыта вершина "+state.current,
      boundary:"Ближайший кандидат в очереди хуже последнего в сохранённом списке. Поиск на слое завершён",
      empty:"Все доступные кандидаты обработаны. Поиск на слое завершён"
    };
    $("action").textContent=actions[state.action]+". Слой "+state.level+". D = "+state.D+".";
    $("neighbors").textContent=state.neighbors.join(", ") || "∅";
    $("new").textContent=describe(state.new_ids);
    $("frontier").textContent=describe(state.frontier);
    $("retained").textContent=describe(state.retained);
    const truth=atEnd?api.exact(activeData,query.vector,activeData===base?base.k:1):[];
    const recall=atEnd?measured.answer_ids.filter(i=>truth.includes(i)).length/truth.length:0;
    $("trace-result").textContent=atEnd?"Ответ "+measured.answer_ids.join(", ")+" · эталон "+truth.join(", ")+
      " · Recall@"+truth.length+" = "+recall.toFixed(3)+" · D = "+measured.D:"";
    $("prev").disabled=cursor===0;
    $("next").disabled=atEnd;
    $("last").disabled=atEnd;
    $("graph-key").textContent="Слой "+state.level+". В каждой строке перечислены соседи, к которым можно перейти из точки слева.";
    const body=$("graph-body");
    body.replaceChildren();
    graph.forEach((neighbors,id)=>{if(neighbors!==null) tableRow(body,[id,activeData.points[id].join(", "),neighbors.join(", ") || "∅"]);});
  }
  function showRows() {
    $("journal-body").replaceChildren();
    rows.forEach(r=>tableRow($("journal-body"),[r.query_id,r.method,r.width,r.answer_ids.join(", "),r.exact_ids.join(", "),r.matches,r.recall.toFixed(3),r.D]));
    for(const id of ["json","csv","complete"]) $(id).disabled=rows.length!==48;
    $("status").textContent=rows.length?rows.length+" опытов в журнале.":"";
  }
  function locationCode() {
    return (($("mode").selectedIndex*100)+$("query").selectedIndex*10+$("method").selectedIndex*5+$("width").selectedIndex)*1000+cursor;
  }
  function restoreCode(code) {
    if(!Number.isSafeInteger(code) || code<0) return;
    const config=Math.floor(code/1000);
    $("mode").selectedIndex=config>=100?1:0;
    choices();
    const local=config%100, queryIndex=Math.floor(local/10), tail=local%10;
    if(queryIndex<$("query").options.length) $("query").selectedIndex=queryIndex;
    $("method").selectedIndex=tail>=5?1:0;
    if(tail%5<$("width").options.length) $("width").selectedIndex=tail%5;
    cursor=code%1000;
  }
  function save() {
    if(restoring) return;
    const step=locationCode(), snapshot={step,hasSeries:rows.length===48,prediction:el("prediction"),observation:el("observation")};
    const requested=++revision;
    store.position(moduleId,step);
    pending=pending.then(()=>requested===revision && store.write(moduleId,snapshot)).catch(()=>{
      $("storage-status").textContent="Не удалось сохранить позицию. Скачайте журнал.";
    });
  }
  function exportFile(format) {
    const data={schema:"ann5-journal-v1",activity_id:moduleId,dataset_id:base.id,prediction:el("prediction"),observation:el("observation"),
      sample:{dataset_id:activeData.id,query_id:query.id,method:el("method"),width:Number(el("width")),step:cursor+1,
        trace:measured.trace},rows};
    const content=format==="json"?JSON.stringify(data,null,2):"\uFEFF"+api.csv(rows);
    const href=URL.createObjectURL(new Blob([content],{type:format==="json"?"application/json":"text/csv;charset=utf-8"}));
    const a=document.createElement("a");
    a.href=href;a.download="05-ann-journal."+format;a.click();
    setTimeout(()=>URL.revokeObjectURL(href),3000);
  }
  $("mode").addEventListener("change",()=>{choices();cursor=0;trace();save();});
  for(const name of ["method","width","query"])
    $(name).addEventListener("change",()=>{cursor=0;trace();save();});
  for(const [id,n] of [["prev",-1],["next",1],["last",Infinity]])
    $(id).addEventListener("click",()=>{cursor=Math.max(0,Math.min(cursor+n,measured.trace.length-1));renderStep();save();});
  for(const id of ["prediction","observation"]) $(id).addEventListener("input",save);
  $("batch").addEventListener("click",()=>{
    if(!el("prediction").trim()) {
      $("status").textContent="Сначала запишите прогноз."; $("prediction").focus(); return;
    }
    rows=api.series(base);showRows();save();
  });
  for(const format of ["json","csv"]) $(format).addEventListener("click",()=>exportFile(format));
  $("complete").addEventListener("click",async()=>{await pending;await store.complete(moduleId);});
  $("passports").textContent=Object.entries(base.indexes).map(([m,idx])=>{
    const params=m==="HNSW"?"M="+idx.parameters.M+", efConstruction="+idx.parameters.efConstruction+
      ", слоёв "+idx.layers.length:"R="+idx.parameters.R+", Lbuild="+idx.parameters.Lbuild+", α="+idx.parameters.alpha_passes.join(" → ");
    return m+" · "+params+", seed="+idx.parameters.seed+", вход="+idx.entry+" · "+idx.build_distance_calls+" вычислений расстояний при построении · SHA-256 "+idx.sha256;
  }).join("\n");
  async function start() {
    choices();
    const bookmark=store.bookmark();
    try {
      const state=await store.read(moduleId);
      restoreCode(store.connected?bookmark.step:state?.step);
      if(state) {
        $("prediction").value=state.prediction || "";
        $("observation").value=state.observation || "";
        if(state.hasSeries) rows=api.series(base);
      }
    } catch(_) {
      restoreCode(bookmark.step);
      $("storage-status").textContent="Хранилище браузера недоступно. После серии скачайте журнал.";
    }
    trace();showRows();restoring=false;
  }
  start();
})();
