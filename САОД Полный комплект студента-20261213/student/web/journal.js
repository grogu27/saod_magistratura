/* Строгая проверка числовых полей; текст отображается только с HTML-экранированием. */
(function(root){
 'use strict';
 const MAX_BYTES=128*1024*1024;
 const byteLength=text=>new TextEncoder().encode(text).byteLength;
 const numericOptions=['k','seed','memory','block','start','budget','maxIter','sampleSize','clusters','scale'];
 function tree(value,depth=0){if(depth>30)throw Error('Слишком глубокий журнал.');if(typeof value==='number'&&!Number.isFinite(value))throw Error('Неконечное число в журнале.');if(typeof value==='string'&&value.length>20000)throw Error('Слишком длинное поле журнала.');
  if(value&&typeof value==='object')for(const [key,item] of Object.entries(value)){if(['__proto__','constructor','prototype'].includes(key))throw Error('Недопустимое поле журнала.');tree(item,depth+1);}
 }
 function validateRuns(runs,modules){
  if(!Array.isArray(runs)||runs.length>1000)throw Error('Журнал должен содержать не более 1000 опытов.');
  if(byteLength(JSON.stringify(runs))>MAX_BYTES-4096)throw Error('Журнал превышает 128 МиБ. Сначала экспортируйте и начните новый журнал.');
  return runs.map(r=>{tree(r);const m=modules.find(m=>m.id===r?.module);if(!m||!r.options||typeof r.options!=='object'||Array.isArray(r.options)||!r.result||!r.model_stats)throw Error('Некорректная запись журнала.');
   for(const key of numericOptions)if(r.options[key]!==undefined&&(typeof r.options[key]!=='number'||!Number.isFinite(r.options[key])))throw Error('Параметр '+key+' должен быть конечным числом.');
   for(const key of ['recall','objective','value','sum'])if(r.result[key]!==undefined&&(typeof r.result[key]!=='number'||!Number.isFinite(r.result[key])))throw Error('Результат должен быть конечным числом.');
   for(const x of Object.values(r.model_stats))if(typeof x!=='number'||!Number.isFinite(x)||x<0)throw Error('Некорректный счётчик журнала.');
   for(const key of ['note','forecast','changed_factor'])if(r[key]!==undefined&&typeof r[key]!=='string')throw Error('Некорректный текст журнала.');
   return {...JSON.parse(JSON.stringify(r)),title:m.title};
  });
 }
 function append(runs,row,modules){return validateRuns([...runs,row],modules);}
 function serialize(runs,version){return JSON.stringify({schema_version:2,course_version:version,runs});}
 function parse(source,modules){if(byteLength(source)>MAX_BYTES)throw Error('Файл журнала больше 128 МиБ.');const data=JSON.parse(source);if(data.schema_version!==2)throw Error('Нужен журнал JSON schema_version: 2');return validateRuns(data.runs,modules);}
 function recover(original,modules){try{return {runs:validateRuns(original,modules),original:null,blocked:false};}catch(error){const runs=[];if(Array.isArray(original))for(const row of original.slice(0,1000)){try{runs.push(validateRuns([row],modules)[0]);}catch(_){}}return {runs,original,blocked:true,error:error.message};}}
 const api={validateRuns,append,serialize,parse,recover,MAX_BYTES};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.Journal=api;
})(typeof globalThis==='undefined'?this:globalThis);
