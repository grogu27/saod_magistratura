/* Deterministic reference traversal shared by the standalone trainer and its tests. */
(function (root) {
  "use strict";
  function distance2(a,b) {
    if (a.length !== b.length) throw Error("Несовпадающие размерности");
    return a.reduce((total,x,i) => total + (x-b[i])**2, 0);
  }
  function exact(data, query, k) {
    if (!(Number.isInteger(k) && k>=1 && k<=data.points.length)) throw Error("Требуется 1 ≤ k ≤ N");
    return data.points.map((p,id) => [distance2(p,query),id])
      .sort((a,b) => a[0]-b[0] || a[1]-b[1]).slice(0,k).map(pair => pair[1]);
  }
  function search(data, query, method, width, k) {
    if (!(Number.isInteger(k) && Number.isInteger(width) && 1<=k && k<=width && width<=data.points.length))
      throw Error("Требуется 1 ≤ k ≤ ширина ≤ N");
    const index = data.indexes[method], cache = new Map(), trace = [];
    function score(id) {
      if (!cache.has(id)) cache.set(id,distance2(data.points[id],query));
      return cache.get(id);
    }
    const compare = (a,b) => score(a)-score(b) || a-b;
    const sorted = items => Array.from(items).sort(compare);
    function event(action,level,current,frontier,retained,neighbors=[],newIds=[]) {
      trace.push({action,level,current,neighbors:[...neighbors],new_ids:newIds,
        frontier:sorted(frontier),retained:sorted(retained),D:cache.size});
    }
    function hnswLayer(start,level,ef) {
      const graph=index.layers[level], frontier=new Set([start]), best=new Set([start]), seen=new Set([start]);
      const first=cache.has(start)?[]:[start];
      score(start);
      event("start",level,start,frontier,best,[],first);
      while (frontier.size) {
        const current=sorted(frontier)[0];
        frontier.delete(current);
        if (compare(current,sorted(best).at(-1))>0) {
          event("boundary",level,current,frontier,best);
          return sorted(best);
        }
        const newIds=[];
        for (const neighbor of graph[current]) {
          if (seen.has(neighbor)) continue;
          seen.add(neighbor);
          if (!cache.has(neighbor)) newIds.push(neighbor);
          score(neighbor);
          if (best.size<ef || compare(neighbor,sorted(best).at(-1))<0) {
            frontier.add(neighbor);
            best.add(neighbor);
            if (best.size>ef) best.delete(sorted(best).at(-1));
          }
        }
        event("expand",level,current,frontier,best,graph[current],newIds);
      }
      event("empty",level,null,frontier,best);
      return sorted(best);
    }
    let start=index.entry, answer;
    if (method==="HNSW") {
      for (let level=index.layers.length-1; level>0; level--)
        start=hnswLayer(start,level,1)[0];
      answer=hnswLayer(start,0,width).slice(0,k);
    } else {
      let active=new Set([start]);
      const expanded=new Set();
      score(start);
      event("start",0,start,active,active,[],[start]);
      function remaining() { return sorted(active).filter(i => !expanded.has(i)); }
      while (remaining().length) {
        const current=remaining()[0];
        expanded.add(current);
        const neighbors=index.neighbors[current];
        const newIds=neighbors.filter(i => !cache.has(i));
        neighbors.forEach(score);
        active=new Set(sorted(new Set([...active,...neighbors])).slice(0,width));
        event("expand",0,current,remaining(),active,neighbors,newIds);
      }
      event("empty",0,null,[],active);
      answer=sorted(active).slice(0,k);
    }
    return {answer_ids:answer,D:cache.size,trace};
  }
  function resultRow(data, query, method, width, k, measured, oracle) {
    const result=measured || search(data,query.vector,method,width,k);
    const truth=oracle || exact(data,query.vector,k);
    const matches=result.answer_ids.filter(i=>truth.includes(i)).length;
    return {activity_id:"05-ann",dataset_id:data.id,index_sha256:data.indexes[method].sha256,query_id:query.id,method,k,width,
      answer_ids:result.answer_ids,exact_ids:truth,matches,recall:matches/k,D:result.D,
      oracle_distance_calls:data.points.length,build_distance_calls:data.indexes[method].build_distance_calls ?? null};
  }
  function series(data) {
    return data.queries.flatMap(q=>{
      const truth=exact(data,q.vector,data.k);
      return ["HNSW","Vamana"].flatMap(m=>data.widths.map(w=>resultRow(data,q,m,w,data.k,null,truth)));
    });
  }
  function csv(rows) {
    const keys=["activity_id","dataset_id","index_sha256","query_id","method","k","width","answer_ids","exact_ids","matches","recall","D","oracle_distance_calls","build_distance_calls"];
    const value = v => '"'+String(Array.isArray(v)?JSON.stringify(v):v).replaceAll('"','""')+'"';
    return [keys.join(","),...rows.map(r=>keys.map(k=>value(r[k])).join(","))].join("\r\n")+"\r\n";
  }
  const api={distance2,exact,search,resultRow,series,csv};
  if(typeof module!=="undefined" && module.exports) module.exports=api;
  else root.ANN=api;
})(globalThis);
