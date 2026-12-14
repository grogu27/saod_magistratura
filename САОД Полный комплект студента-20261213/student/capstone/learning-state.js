/* Один SCORM 1.2 SCO: компактная закладка в LMS, полный журнал в IndexedDB. */
(function(){
 'use strict';
 const modules=typeof Course==='undefined'?[]:Course.modules.map(m=>m.id);
 const apiExpected=!!(window.SCORM_COURSE||window.SCORM_MODULE);
 const namespace='ms-algos-course-v2/'+window.location.origin+window.location.pathname.replace(/(\/mod_scorm\/content\/)\d+/, '$1').replace(/\/web\/index\.html$/,'');
 let api=null,db=null,completed=false,learner='local',done=[],current=modules[0]||'',step=0,closed=false;
 const uuid=()=>{if(window.crypto?.randomUUID)return window.crypto.randomUUID();if(window.crypto?.getRandomValues){const b=new Uint32Array(4);window.crypto.getRandomValues(b);return Array.from(b,x=>x.toString(16)).join('-');}return Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);};
 let attempt='standalone',apiError='',identified=false;
 function message(text){const el=document.getElementById('storage-status');if(el)el.textContent=text;}
 function ok(result){return String(result)==='true';}
 function value(name){const v=api.LMSGetValue(name);if(api.LMSGetLastError&&String(api.LMSGetLastError())!=='0')throw Error('Moodle не подтвердил чтение '+name);return v;}
 function set(name,v){if(!ok(api.LMSSetValue(name,v)))throw Error('Moodle не подтвердил сохранение. Экспортируйте журнал.');}
 function commit(){if(!ok(api.LMSCommit('')))throw Error('Moodle не подтвердил закладку. Экспортируйте журнал.');}
 function notify(){window.dispatchEvent(new CustomEvent('learningprogress',{detail:{done:done.slice(),total:modules.length}}));}
 try{
  let w=window;for(let i=0;i<8;i++){try{if(w.API){api=w.API;break;}if(w.parent===w)break;w=w.parent;}catch(_){break;}}
  if(!api){try{api=window.opener?.API||null;}catch(_){}}
  if(api){
   if(!ok(api.LMSInitialize(''))){api=null;throw Error('Moodle не подтвердил начало сессии. Экспортируйте работу.');}
   learner=value('cmi.core.student_id');if(!learner)throw Error('Moodle не передал идентификатор пользователя. Экспортируйте работу.');identified=true;
   const status=value('cmi.core.lesson_status');completed=status==='completed'||status==='passed';
   let saved=null;try{saved=JSON.parse(value('cmi.suspend_data')||'null');}catch(_){apiError='Закладка Moodle повреждена или недоступна. Для полного переноса используйте JSON.';}
   attempt=saved&&typeof saved.attempt==='string'&&/^[a-zA-Z0-9-]{1,100}$/.test(saved.attempt)?saved.attempt:uuid();
   if(saved){current=modules.includes(saved.module)?saved.module:current;step=Number.isSafeInteger(saved.step)&&saved.step>=0?saved.step:0;done=Array.isArray(saved.done)?[...new Set(saved.done.filter(x=>modules.includes(x)))]:[];}
   if(completed && modules.length===1)done=modules.slice();
   if(!completed&&status!=='incomplete'){set('cmi.core.lesson_status','incomplete');commit();}
  }
 }catch(e){apiError=e.message;if(!identified){api=null;attempt=uuid();learner='unavailable';}}
 if(!api&&apiExpected){learner='unavailable';attempt=uuid();apiError='Связь с Moodle не установлена. Эта временная сессия не восстанавливается автоматически: экспортируйте JSON.';}
 const ready=new Promise((resolve,reject)=>{
  try{const request=indexedDB.open('ms-algos-learning',1);
   request.onupgradeneeded=()=>request.result.createObjectStore('states');
   request.onsuccess=()=>{db=request.result;resolve();};request.onerror=()=>reject(request.error);
  }catch(e){reject(e);}
 });
 ready.catch(()=>message('Автосохранение недоступно. Сохраните работу через экспорт JSON.'));
 const key=module=>JSON.stringify([namespace,learner,attempt,module]);
 function bookmark(module= current,position=step){
  if(!api||closed)return true;
  if(modules.includes(module)){current=module;step=Number.isSafeInteger(position)&&position>=0?position:0;}
  const compact=JSON.stringify({v:2,attempt,module:current,step,done});
  if(compact.length>4096)throw Error('Закладка слишком велика. Экспортируйте журнал.');
  set('cmi.core.lesson_location',current+':'+step);set('cmi.suspend_data',compact);
  set('cmi.core.exit',completed?'':'suspend');commit();return true;
 }
 async function read(module){await ready;return new Promise((resolve,reject)=>{const r=db.transaction('states').objectStore('states').get(key(module));r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
 async function localWrite(module,state){await ready;await new Promise((resolve,reject)=>{const t=db.transaction('states','readwrite');t.objectStore('states').put(state,key(module));t.oncomplete=resolve;t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error);});}
 window.LearningState={
  get connected(){return !!api;},
  read,
  async write(module,state){
   let local=true;try{await localWrite(module,state);}catch(_){local=false;}
   try{if(module!=='journal'&&module!=='course-progress')bookmark(module,state.step);
    if(!local)message('Не удалось сохранить работу в браузере. Экспортируйте JSON.');
    else if(apiError)message(apiError);
    else message('Работа сохранена в этом браузере. Для переноса полного журнала используйте JSON.');
   }catch(e){apiError=e.message;message(e.message);}
  },
  bookmark(){return {version:2,attempt,module:current,step,done:done.slice()};},
  completedModules(){return done.slice();},
  position(module,position){if(modules.includes(module)&&Number.isSafeInteger(position)&&position>=0){current=module;step=position;}},
  async complete(module){
   if(!modules.includes(module)){message('Неизвестная тема: завершение не сохранено.');return;}
   const previous=done.slice();if(!done.includes(module))done.push(module);
   try{
    if(api){bookmark(module,module===current?step:0);if(done.length===modules.length&&!completed){set('cmi.core.lesson_status','completed');commit();completed=true;}}
    try{await localWrite('course-progress',{done:done.slice()});}catch(_){/* LMS bookmark remains authoritative. */}
    if(api)apiError='';notify();if(!api&&apiExpected){message(apiError+' Отмечено тем: '+done.length+'.');return;}message(done.length===modules.length?
      (window.SCORM_MODULE?'Работа с тренажёром завершена. Отчёт и файлы сдайте в задании Moodle.':api?'Moodle подтвердил завершение всего практикума. Отчёты оцениваются отдельно.':'Темы тренажёра отмечены. Экспортируйте опыты и сдайте отчёты.'):
      `Тема отмечена: ${done.length} из ${modules.length}. Отчёт сдаётся отдельно.`);
   }catch(e){done=previous;apiError=e.message;message(e.message);notify();}
  }
 };
 if(!api)read('course-progress').then(saved=>{if(Array.isArray(saved?.done)){done=[...new Set(saved.done.filter(x=>modules.includes(x)))];notify();}}).catch(()=>{});
 if(apiError)message(apiError);
 const finish=()=>{if(api&&!closed){try{bookmark();if(!ok(api.LMSFinish('')))throw Error('Moodle не подтвердил закрытие сессии. Экспортируйте журнал.');}catch(e){message(e.message);}closed=true;}};
 window.addEventListener('pagehide',finish);
})();
