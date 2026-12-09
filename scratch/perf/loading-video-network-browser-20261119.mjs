import fs from 'node:fs';
const tabs=await fetch('http://127.0.0.1:9340/json/list').then(r=>r.json());
const ws=new WebSocket(tabs[0].webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
let id=0;const pending=new Map();ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);}};
const send=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,m=>m.error?reject(Error(m.error.message)):resolve(m.result));ws.send(JSON.stringify({id:n,method,params}));});
const evaluate=async(expression)=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function waitFor(expression){for(let i=0;i<100;i++){if(await evaluate(expression))return;await sleep(150);}throw Error('wait failed: '+expression);}
const cases=[
 {id:'unsupported',connection:null,online:true,allowed:false},
 {id:'unknown',connection:{effectiveType:'4g',saveData:false},online:true,allowed:false},
 {id:'slow3g',connection:{effectiveType:'3g',saveData:false,downlink:1,rtt:300},online:true,allowed:false},
 {id:'slow4g',connection:{effectiveType:'4g',saveData:false,downlink:2,rtt:100},online:true,allowed:false},
 {id:'savedata',connection:{effectiveType:'4g',saveData:true,downlink:50,rtt:20},online:true,allowed:false},
 {id:'offline',connection:{effectiveType:'4g',saveData:false,downlink:50,rtt:20},online:false,allowed:false},
 {id:'fast',connection:{effectiveType:'4g',saveData:false,downlink:50,rtt:20},online:true,allowed:true},
 {id:'error',connection:{effectiveType:'4g',saveData:false,downlink:50,rtt:20},online:true,allowed:true},
 {id:'downgrade',connection:{effectiveType:'4g',saveData:false,downlink:50,rtt:20},online:true,allowed:true},
];
let media=[],paused=[];
ws.addEventListener('message',event=>{const m=JSON.parse(event.data);if(m.method==='Network.requestWillBeSent'&&/\.mp4(?:$|\?)/.test(m.params.request.url))media.push(m.params.request.url);if(m.method==='Fetch.requestPaused')paused.push(m.params.requestId);});
try{
 await send('Page.enable');await send('Network.enable');await send('Network.setCacheDisabled',{cacheDisabled:true});await send('Fetch.enable',{patterns:[{urlPattern:'*.mp4*',requestStage:'Request'}]});
 await send('Page.addScriptToEvaluateOnNewDocument',{source:`(()=>{const cases=${JSON.stringify(cases)};const c=cases.find(c=>c.id===new URL(location.href).searchParams.get('scenario'));if(!c)return;const connection=c.connection?Object.assign(new EventTarget(),c.connection):undefined;Object.defineProperty(navigator,'connection',{configurable:true,value:connection});Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>c.online});window.__mediaQA={pauses:0,loads:0};const pause=HTMLMediaElement.prototype.pause,load=HTMLMediaElement.prototype.load;HTMLMediaElement.prototype.pause=function(){window.__mediaQA.pauses++;return pause.call(this)};HTMLMediaElement.prototype.load=function(){window.__mediaQA.loads++;return load.call(this)};})()`});
 for(const c of cases){
  media=[];paused=[];
  await send('Page.navigate',{url:'http://127.0.0.1:3012/scratch/perf/loading-video-fixture.html?scenario='+c.id});
  await waitFor(`!!window.__loadingQA&&document.body.textContent.includes('Game loading')&&!!document.querySelector('form')`);await sleep(150);
  if(!await evaluate(`!!window.__mediaQA`))throw Error('network hint override did not run for '+c.id);
  if(!c.allowed){if(media.length||await evaluate(`!!document.querySelector('video, source[src*=mp4], link[href*=mp4]')`))throw Error(c.id+' requested movie');await evaluate(`window.__loadingQA.enter()`);await waitFor(`window.__loadingQA.entered===1`);}
  else{
   for(let i=0;i<60&&!media.length;i++)await sleep(50);
   if(!media.length||!await evaluate(`!!document.querySelector('video')`))throw Error(c.id+' fast connection did not attach movie');
   if(c.id==='error'){for(const requestId of paused.splice(0))await send('Fetch.failRequest',{requestId,errorReason:'Failed'}).catch(()=>{});await waitFor(`!document.querySelector('video')`);}
   else if(c.id==='downgrade'){await evaluate(`navigator.connection.downlink=0.1;navigator.connection.dispatchEvent(new Event('change'))`);await waitFor(`!document.querySelector('video')`);const count=media.length;await evaluate(`navigator.connection.downlink=50;navigator.connection.dispatchEvent(new Event('change'))`);await sleep(100);if(await evaluate(`!!document.querySelector('video')`)||media.length!==count)throw Error('movie reenabled after downgrade');}
   else{await evaluate(`window.__lastVideo=document.querySelector('video');window.__loadingQA.enter()`);await waitFor(`window.__loadingQA.entered===1`);if(!await evaluate(`window.__lastVideo.getAttribute('src')===null&&window.__mediaQA.pauses>0&&window.__mediaQA.loads>0`))throw Error('movie cleanup failed');}
  }
  console.log(JSON.stringify({scenario:c.id,mediaRequests:media.length,videoBodyDownloaded:false,passed:true}));
  for(const requestId of paused.splice(0))await send('Fetch.failRequest',{requestId,errorReason:'Aborted'}).catch(()=>{});
 }
}finally{await send('Fetch.disable').catch(()=>{});ws.close();}
