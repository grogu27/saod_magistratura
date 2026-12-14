/* Запуск подготовленной демонстрации, измерения и ограниченный fallback. */
(function(){
 'use strict';
 const ms=value=>value===0?'ниже разрешения таймера':value.toFixed(3)+' мс';
 const $=id=>document.getElementById(id),workerURL=new URL('wasm-worker.js',document.currentScript.src);
 let active=null;
 function cancel(){if(active){active.cancel();active=null;}}
 function limitedJS(input,k,reason){const data=VectorKernel.validate(input,k);if(data.n*data.d>20000)throw Error(reason+' Для JS без Worker уменьшите N × d до 20 000.');
  const javascript={engine:'javascript',load_ms:0,compile_ms:0,...VectorKernel.measure(()=>VectorKernel.compute(data))};
  return {n:data.n,d:data.d,k,engine:'javascript',wasm:null,javascript,reason,topk:AlgoLab.topk(javascript.scores,k,'heap').items};
 }
 function run(input,k){cancel();VectorKernel.validate(input,k);
  if(typeof Worker==='undefined')return Promise.resolve().then(()=>limitedJS(input,k,'Worker недоступен. Использован ограниченный JavaScript.'));
  return new Promise((resolve,reject)=>{
   let worker,timer,settled=false;const finish=(error,result)=>{if(settled)return;settled=true;clearTimeout(timer);worker?.terminate();active=null;if(error)reject(error);else resolve(result);};
   active={cancel:()=>finish(Error('Вычисление отменено.'))};
   timer=setTimeout(()=>finish(Error('Превышен предел 5 секунд. Уменьшите данные и повторите запуск.')),5000);
   try{worker=new Worker(workerURL);worker.onmessage=e=>{if(e.data.error)finish(Error(e.data.error));else finish(null,e.data.result);};
    worker.onerror=e=>{e.preventDefault();try{finish(null,limitedJS(input,k,'Worker заблокирован. Использован ограниченный JavaScript.'));}catch(error){finish(error);}};
    worker.postMessage({input,k});
   }catch(e){try{finish(null,limitedJS(input,k,'Worker недоступен. Использован ограниченный JavaScript.'));}catch(error){finish(error);}}
  });
 }
 window.WasmDemo={run,cancel};
 let request=0;
 $('wasm-run').onclick=async()=>{const revision=++request;$('wasm-output').textContent='Выполняется сравнение…';$('wasm-cancel').disabled=false;$('wasm-run').disabled=true;
  try{if($('param-metric')?.value!=='l2'||$('param-normalize')?.checked)throw Error('Для сравнения выберите L2² без нормализации.');
   const raw=JSON.parse($('data-input').value),input={points:raw.points,query:raw.query},result=await run(input,Number($('param-k').value));if(revision!==request)return;
   const text=[result.reason,result.wasm?`WASM: загрузка ${ms(result.wasm.load_ms)}; компиляция ${ms(result.wasm.compile_ms)}; медиана ядра ${ms(result.wasm.median_ms)}.`:'',`JavaScript: медиана ядра ${ms(result.javascript.median_ms)}. Семь измерений после прогрева.`,result.wasm?`Расстояния в допуске: ${result.equal_distances?'да':'нет'}; top-k совпадает: ${result.equal_topk?'да':'нет'}.`:'', 'Ответ: '+result.topk.map(x=>'#'+x.id).join(', '),'Подготовка данных и top-k не входят во время ядра. Ускорение не гарантируется. Результат добавлен в журнал.'].filter(Boolean).join('\n');
   const detail={input,result,saved:false};window.dispatchEvent(new CustomEvent('wasmresult',{detail}));$('wasm-output').textContent=detail.saved?text:text.replace('Результат добавлен в журнал.','Результат не добавлен в журнал: проверьте ограничения журнала или экспортируйте прежние опыты.');
  }catch(e){if(revision===request)$('wasm-output').textContent=e.message;}
  finally{if(revision===request){$('wasm-cancel').disabled=true;$('wasm-run').disabled=false;}}
 };
 $('wasm-cancel').onclick=()=>cancel();
 window.addEventListener('hashchange',()=>{++request;cancel();$('wasm-cancel').disabled=true;$('wasm-run').disabled=false;});
})();
