/* Числовой контракт для JS и WASM. Не содержит DOM или сетевых вызовов. */
(function(root){
 'use strict';
 function validate(input,k){
  const points=input?.points,query=input?.query,n=points?.length,d=query?.length;
  if(!Array.isArray(points)||!Array.isArray(query)||!n||!d||n*d>1000000)throw Error('Нужна непустая матрица: N × d ≤ 1 000 000.');
  if(!Number.isSafeInteger(k)||k<0||k>n)throw Error('k — целое от 0 до N.');
  const finite=x=>typeof x==='number'&&Number.isFinite(x);
  if(!query.every(finite)||!points.every(row=>Array.isArray(row)&&row.length===d&&row.every(finite)))throw Error('Нужны конечные координаты и одинаковая размерность.');
  return {matrix:Float64Array.from(points.flat()),query:Float64Array.from(query),n,d,k};
 }
 function compute({matrix,query,n,d}){
  const output=new Float64Array(n);for(let i=0;i<n;i++){let sum=0;for(let j=0;j<d;j++){const delta=matrix[i*d+j]-query[j];sum+=delta*delta;}if(!Number.isFinite(sum))throw Error('Переполнение L2²: уменьшите масштаб координат.');output[i]=sum;}return output;
 }
 function measure(fn){const samples=[];fn();let scores;for(let i=0;i<7;i++){const start=performance.now();scores=fn();samples.push(performance.now()-start);}const sorted=samples.slice().sort((a,b)=>a-b);return {scores:Array.from(scores),compute_samples_ms:samples,median_ms:sorted[3]};}
 const api={validate,compute,measure};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.VectorKernel=api;
})(typeof globalThis==='undefined'?this:globalThis);
