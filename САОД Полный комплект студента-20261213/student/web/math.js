const courseFontURL=new URL('./vendor/mathjax/newcm',document.currentScript.src).href;
/* MathJax локален. Moodle Page использует отдельный штатный фильтр. */
window.MathJax={
 loader:{paths:{'mathjax-newcm':courseFontURL}},
 output:{font:'mathjax-newcm',fontPath:courseFontURL},
 tex:{inlineMath:[['\\(','\\)']],displayMath:[['\\[','\\]']],processEscapes:true},
 svg:{fontCache:'local'},
 options:{enableEnrichment:false,enableSpeech:false,enableBraille:false,enableExplorer:false,menuOptions:{settings:{enrich:false,speech:false,braille:false,assistiveMml:true}},skipHtmlTags:['script','noscript','style','textarea','pre','code']},
 startup:{typeset:false}
};
window.CourseMath={
 queue:Promise.resolve(),
 typeset(node){
  this.queue=this.queue.catch(()=>{}).then(async()=>{
   await MathJax.startup.promise;
   if(!node.isConnected)return;
   MathJax.typesetClear([node]);
   await MathJax.typesetPromise([node]);
  }).catch(error=>{console.error('Математическая вёрстка:',error);});
 }
};
