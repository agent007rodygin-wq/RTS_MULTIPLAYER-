import fs from 'node:fs';
const builtJs=fs.readFileSync(process.env.PROFILE_BUNDLE_PATH || 'dist/'+fs.readFileSync('dist/index.html','utf8').match(/src="\/([^"]+\.js)"/)[1]);
const replacement623=process.env.PROFILE_REPLACE_623?fs.readFileSync(process.env.PROFILE_REPLACE_623):null;
const inventory={10001:0,10013:30,10032:5};
const record={id:'startupfixture1',collectionId:'_pb_users_auth_',collectionName:'users',name:'Startup Fixture',username:'startupfixture1',email:'fixture@example.invalid',verified:true,gold:100,rubies:10,level:1,glory:0,energy:500,reputation:1,inventory,lastX:950,lastY:981,tutorialCompleted:true,townHallTutorialCompleted:true,data:{lastX:950,lastY:981,inventory,tutorialCompleted:true,townHallTutorialCompleted:true,achievements:[],claimedAchievements:[]}};
const token=Buffer.from('{}').toString('base64url')+'.'+Buffer.from(JSON.stringify({id:record.id,exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.synthetic-not-a-valid-server-signature';
const cdpBase=`http://127.0.0.1:${Number(process.env.PROFILE_CDP_PORT||9340)}`;
const tab=await fetch(cdpBase+'/json/new?about:blank',{method:'PUT'}).then(r=>r.json());
const ws=new WebSocket(tab.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
let id=0;const pending=new Map(),errors=[],failed=[];let blockedWrites=0,reads=0,staticRequests=0,animationRequests=0;
const requestedAssetUrls=new Set();
const requestedAssetTimeline=[];
const profileStartedAt=Date.now();
const worldFixturePath=process.env.PROFILE_WORLD_FIXTURE_PATH;
const replayWorld=process.env.PROFILE_REPLAY_WORLD === '1';
const recordWorld=process.env.PROFILE_RECORD_WORLD === '1';
const worldFixture=replayWorld?JSON.parse(fs.readFileSync(worldFixturePath,'utf8')):{};
let worldRecorded=0,worldReplayHits=0,worldReplayMisses=0;
const isWorldGet=url=>/^\/api\/collections\/(?:buildings|map_resources|dropped_items)\/records(?:\/|$)/.test(url.pathname);
const worldKey=url=>url.pathname+url.search;
let heapSnapshotStream=null,heapSnapshotBytes=0;
let tracingCompleteResolve;const tracingComplete=new Promise(resolve=>{tracingCompleteResolve=resolve;});
const send=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,m=>m.error?reject(Error(m.error.message)):resolve(m.result));ws.send(JSON.stringify({id:n,method,params}));});
const fulfill=(requestId,body,status=200)=>send('Fetch.fulfillRequest',{requestId,responseCode:status,responseHeaders:[{name:'Content-Type',value:'application/json'},{name:'Access-Control-Allow-Origin',value:'*'},{name:'Access-Control-Allow-Headers',value:'authorization,content-type'},{name:'Access-Control-Allow-Methods',value:'GET,POST,PATCH,DELETE,OPTIONS'}],body:Buffer.from(JSON.stringify(body)).toString('base64')});
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);return;}if(m.method==='Tracing.tracingComplete')tracingCompleteResolve(m.params);if(m.method==='Page.javascriptDialogOpening')void send('Page.handleJavaScriptDialog',{accept:true});if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);
 if(m.method==='HeapProfiler.addHeapSnapshotChunk'&&heapSnapshotStream){heapSnapshotBytes+=Buffer.byteLength(m.params.chunk);heapSnapshotStream.write(m.params.chunk);}
 if(m.method==='Fetch.requestPaused')void(async()=>{const {requestId,request}=m.params;const url=new URL(request.url);try{
  if(m.params.responseStatusCode!==undefined){
   if(recordWorld&&request.method==='GET'&&isWorldGet(url)&&m.params.responseStatusCode===200){
    const response=await send('Fetch.getResponseBody',{requestId});
    worldFixture[worldKey(url)]={status:200,body:response.base64Encoded?response.body:Buffer.from(response.body).toString('base64')};
    worldRecorded++;
   }
   await send('Fetch.continueRequest',{requestId});return;
  }
  if(/^\/assets\/index-.*\.js$/.test(url.pathname)){await send('Fetch.fulfillRequest',{requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:'text/javascript'}],body:builtJs.toString('base64')});return;}
  if(replacement623&&url.pathname.endsWith('/623.webp')){await send('Fetch.fulfillRequest',{requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:'image/webp'},{name:'Access-Control-Allow-Origin',value:'*'}],body:replacement623.toString('base64')});return;}
  if(!url.pathname.startsWith('/api/')){if(/\.(?:png|webp|jpe?g|svg)(?:$|\?)/i.test(request.url)){staticRequests++;requestedAssetUrls.add(url.pathname);if(process.env.PROFILE_ASSET_TIMELINE_PATH)requestedAssetTimeline.push({url:url.pathname,ms:Date.now()-profileStartedAt});if(url.pathname.includes('/animation/'))animationRequests++;}await send('Fetch.continueRequest',{requestId});return;}
  if(request.method==='OPTIONS'){await fulfill(requestId,{},204);return;}
  if(url.pathname==='/api/collections/users/auth-refresh'){await fulfill(requestId,{token,record});return;}
  if(request.method!=='GET'){blockedWrites++;await fulfill(requestId,{message:'Read-only synthetic fixture: mutation blocked'},503);return;}
  if(url.pathname==='/api/realtime'){await fulfill(requestId,{message:'Synthetic fixture: SSE disabled'},503);return;}
  if(url.pathname==='/api/collections/users/records/'+record.id){await fulfill(requestId,record);return;}
  if(url.pathname==='/api/collections/users/records'&&(url.searchParams.get('filter')||'').includes(record.id)){await fulfill(requestId,{page:1,perPage:1,totalItems:1,totalPages:1,items:[record]});return;}
  if(url.pathname.startsWith('/api/collections/private_messages/')){await fulfill(requestId,{page:1,perPage:200,totalItems:0,totalPages:0,items:[]});return;}
  if(replayWorld&&isWorldGet(url)){
   if(url.pathname==='/api/collections/buildings/records'&&/ownerId="guest_[^" ]+"/.test(url.searchParams.get('filter')||'')){
    await fulfill(requestId,{page:1,perPage:500,totalItems:0,totalPages:0,items:[]});return;
   }
   const saved=worldFixture[worldKey(url)];
   if(saved){worldReplayHits++;await send('Fetch.fulfillRequest',{requestId,responseCode:saved.status,responseHeaders:[{name:'Content-Type',value:'application/json'},{name:'Access-Control-Allow-Origin',value:'*'}],body:saved.body});return;}
   worldReplayMisses++;failed.push({path:worldKey(url),error:'missing world fixture'});
   await fulfill(requestId,{message:'Missing world fixture'},503);return;
  }
  reads++;await send('Fetch.continueRequest',{requestId,headers:Object.entries(request.headers).filter(([name])=>name.toLowerCase()!=='authorization').map(([name,value])=>({name,value}))});
 }catch(error){failed.push({path:url.pathname,error:String(error).slice(0,120)});await fulfill(requestId,{message:'fixture read failed'},503).catch(()=>{});}})();};
const evaluate=async expression=>(await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})).result.value;
try{
 await send('Page.enable');await send('Runtime.enable');
 if(process.env.PROFILE_DISABLE_CACHE==='1'){
  await send('Network.enable');
  await send('Network.setCacheDisabled',{cacheDisabled:true});
 }
 await send('Emulation.setDeviceMetricsOverride',{width:Number(process.env.PROFILE_WIDTH||1600),height:Number(process.env.PROFILE_HEIGHT||813),deviceScaleFactor:1,mobile:false});
 const cpuRate=Number(process.env.PROFILE_CPU_RATE||1);
 if(cpuRate>1) await send('Emulation.setCPUThrottlingRate',{rate:cpuRate});
 await send('Fetch.enable',{patterns:[{urlPattern:'*',requestStage:'Request'},...(recordWorld?[{urlPattern:'*/api/collections/buildings/records*',requestStage:'Response'},{urlPattern:'*/api/collections/map_resources/records*',requestStage:'Response'},{urlPattern:'*/api/collections/dropped_items/records*',requestStage:'Response'}]:[])]});
 const renderScale=Number(process.env.PROFILE_RENDER_SCALE||1);
 const {identifier}=await send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin==='https://basingsecryptocity.duckdns.org'){localStorage.clear();localStorage.setItem('pocketbase_auth',${JSON.stringify(JSON.stringify({token,model:record}))});if(${process.env.PROFILE_NO_PERF !== '1'})localStorage.setItem('startupDebug','1');if(${renderScale}<1){const settings=JSON.stringify({preset:'medium',renderScale:${renderScale}});localStorage.setItem('graphics-settings:guest',settings);localStorage.setItem('graphics-settings:startupfixture1',settings);}Object.defineProperty(navigator,'connection',{configurable:true,value:{saveData:true}});if(${process.env.PROFILE_MAIN_CANVAS_ALPHA_FALSE === '1'}){const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,options){return original.call(this,type,type==='2d'&&this.classList.contains('cursor-grab')?{...options,alpha:false}:options)}}if(${process.env.PROFILE_TRACK_CANVAS_ORIGINS === '1'}){const original=CanvasRenderingContext2D.prototype.drawImage;CanvasRenderingContext2D.prototype.drawImage=function(image,...args){if(this.canvas.width<700&&this.canvas.height<700&&!this.canvas.__sourceUrl)this.canvas.__sourceUrl=String(image?.currentSrc||image?.src||image?.__sourceUrl||'unknown');return original.call(this,image,...args)}}}`});
 await send('Page.navigate',{url:'https://basingsecryptocity.duckdns.org/#'+(process.env.PROFILE_START_HASH||'950,981')});
 let entered=false;
 for(let i=0;i<120;i++){
  await new Promise(r=>setTimeout(r,500));
  const state=await evaluate(`({loading:!!document.querySelector('h1')?.textContent?.toLowerCase().includes('game loading'),percent:document.body?.innerText.match(/Loading\\.\\.\\. (\\d+)%/i)?.[1],lastStep:window.__APP_STARTUP_DEBUG__?.lastStep,events:window.__APP_STARTUP_DEBUG__?.events?.slice(-3).map(x=>x.step)})`);
  if(i%10===0)console.log(JSON.stringify({elapsed:(i+1)/2,...state,reads,blockedWrites,errors:errors.slice(-2)}));
  if(state&&!state.loading&&i>4){entered=true;break;}
 }
 if (entered) {
  if(process.env.PROFILE_CLEAR_RESET_GLOBAL==='1')await send('Runtime.evaluate',{expression:`Object.defineProperty(window,'handleResetMap',{configurable:true,get(){return undefined},set(){}})`});
  if(process.env.PROFILE_CLEAR_APP_GLOBALS==='1')await send('Runtime.evaluate',{expression:`for(const key of ['handleResetMap','__triggerLevelUpJuice','restartFTUETour','forceClearAuth','__testHelpers','__banDeepProbe'])Object.defineProperty(window,key,{configurable:true,get(){return undefined},set(){}})`});
  if (process.env.PROFILE_WALK === '1') {
   if (process.env.PROFILE_DRAW_USAGE === '1') await send('Runtime.evaluate',{expression:`(() => { const proto=CanvasRenderingContext2D.prototype, original=proto.drawImage, seen=new Map();proto.drawImage=function(image,...args){const url=String(image?.currentSrc||image?.src||image?.__sourceUrl||'');if(url){const path=url.split('?')[0];seen.set(path,(seen.get(path)||0)+1)}return original.call(this,image,...args)};window.__drawUse=()=>{proto.drawImage=original;return [...seen]};})()`});
   const chromeProfile=process.env.PROFILE_CHROME_DIR||'/tmp/game-longwalk-chrome-20261203';
   const memoryProcesses=()=>{
    const totals={processes:0,rssMB:0,pssMB:0,privateDirtyMB:0,types:{}};
    for(const entry of fs.readdirSync('/proc')){
     if(!/^\d+$/.test(entry))continue;
     try{
      const cmdline=fs.readFileSync(`/proc/${entry}/cmdline`,'utf8').replaceAll('\0',' ');
      if(!cmdline.includes(chromeProfile)||!cmdline.includes('/chrome'))continue;
      const rollup=fs.readFileSync(`/proc/${entry}/smaps_rollup`,'utf8');
      const get=name=>Number(rollup.match(new RegExp(`^${name}:\\s+(\\d+) kB`,'m'))?.[1]||0)/1024;
      const type=cmdline.match(/--type=([^ ]+)/)?.[1]||'browser';
      totals.processes++;totals.rssMB+=get('Rss');totals.pssMB+=get('Pss');totals.privateDirtyMB+=get('Private_Dirty');
      const group=totals.types[type]||(totals.types[type]={count:0,pssMB:0});group.count++;group.pssMB+=get('Pss');
     }catch{}
    }
    for(const key of ['rssMB','pssMB','privateDirtyMB'])totals[key]=+totals[key].toFixed(1);
    for(const group of Object.values(totals.types))group.pssMB=+group.pssMB.toFixed(1);
    return totals;
   };
   const snapshot=async label=>{
    const before=memoryProcesses();
    const browser=await evaluate(`({hash:location.hash,heapMB:performance.memory?.usedJSHeapSize/1048576,perf:window.__PERF__?.report?.()})`);
    await send('HeapProfiler.enable');await send('HeapProfiler.collectGarbage');
    const after=memoryProcesses();
    const postGcHeapMB=await evaluate(`performance.memory?.usedJSHeapSize/1048576`);
    if(label==='start'&&process.env.PROFILE_START_HEAP_SNAPSHOT_PATH){
     heapSnapshotStream=fs.createWriteStream(process.env.PROFILE_START_HEAP_SNAPSHOT_PATH);
     await send('HeapProfiler.takeHeapSnapshot',{reportProgress:false});
     await new Promise((resolve,reject)=>heapSnapshotStream.end(error=>error?reject(error):resolve()));
     console.log(JSON.stringify({heapSnapshotPath:process.env.PROFILE_START_HEAP_SNAPSHOT_PATH,heapSnapshotBytes}));
     heapSnapshotStream=null;heapSnapshotBytes=0;
    }
    const item={label,elapsedSec:+((Date.now()-walkStarted)/1000).toFixed(1),staticRequests,animationRequests,reads,blockedWrites,browser,postGcHeapMB,processBefore:before,processAfterGC:after};
    console.log(JSON.stringify({walk:item}));return item;
   };
   const walkStarted=Date.now();
   const route=process.env.PROFILE_WALK_STATIONARY === '1'
    ? [[950,981]]
    : [[950,981],[850,930],[750,850],[650,750],[550,650],[450,550],[550,650],[650,750],[750,850],[850,930],[950,981]];
   const laps=Math.max(1,Number(process.env.PROFILE_WALK_LAPS||2));
   const stayMs=Math.max(1000,Number(process.env.PROFILE_WALK_STAY_MS||15000));
   await snapshot('start');
   for(let lap=0;lap<laps;lap++)for(let stop=0;stop<route.length;stop++){
    const [x,y]=route[stop];
    await send('Runtime.evaluate',{expression:`location.hash='#${x},${y}'`});
    await new Promise(r=>setTimeout(r,stayMs));
    await snapshot(`lap${lap+1}-stop${stop}-${x},${y}`);
   }
   console.log(JSON.stringify({walkSummary:{durationSec:+((Date.now()-walkStarted)/1000).toFixed(1),laps,stops:route.length,staticRequests,animationRequests,reads,blockedWrites,worldRecorded,worldReplayHits,worldReplayMisses,errors:errors.slice(-4)}}));
   if (process.env.PROFILE_DRAW_USAGE === '1') console.log(JSON.stringify({drawUsage:await evaluate(`window.__drawUse?.()`)}));
  }
  if (process.env.PROFILE_BITMAP_PROBE === '1') {
   const swap = process.env.PROFILE_BITMAP_SWAP === '1';
   const skip = process.env.PROFILE_SKIP_128_113 === '1';
   await send('Runtime.evaluate',{expression:`(() => { const original=CanvasRenderingContext2D.prototype.drawImage; const bitmapCache=new WeakMap();let conversions=0,draws=0,bitmapDraws=0;CanvasRenderingContext2D.prototype.drawImage=function(image,...args){let source=image;if(image instanceof HTMLCanvasElement&&image.width===128&&image.height===113){draws++;if(${skip})return;let cached=bitmapCache.get(image);if(!cached){bitmapCache.set(image,{pending:true});createImageBitmap(image).then(bitmap=>{bitmapCache.set(image,{bitmap});conversions++;}).catch(()=>{});}else if(cached.bitmap&&${swap}){source=cached.bitmap;bitmapDraws++;}}return original.call(this,source,...args);};window.__bitmapProbe=()=>({conversions,draws,bitmapDraws});})()`});
  }
  if (process.env.PROFILE_DRAW_SAMPLES === '1') {
   await new Promise(r=>setTimeout(r,5000));
   await send('Runtime.evaluate',{expression:`(() => { const proto=CanvasRenderingContext2D.prototype, original=proto.drawImage; const samples=new Map(); let count=0; proto.drawImage=function(image,...args){ const source=String(image?.__sourceUrl||image?.currentSrc||image?.src||'canvas:'+image?.width+'x'+image?.height).split('/').slice(-3).join('/'); const key=(image instanceof HTMLCanvasElement?'canvas:'+image.width+'x'+image.height+' <- '+source:source)+' | blur='+this.shadowBlur+' alpha='+this.globalAlpha+' filter='+this.filter; const prev=samples.get(key)||{count:0,totalMs:0,maxCallMs:0,sourceWidth:image?.naturalWidth||image?.width||0,sourceHeight:image?.naturalHeight||image?.height||0,maxDestArea:0}; prev.count++; const w=args.length===2?(image?.naturalWidth||image?.width||0):args.at(-2),h=args.length===2?(image?.naturalHeight||image?.height||0):args.at(-1); prev.maxDestArea=Math.max(prev.maxDestArea,Math.abs((w||0)*(h||0))); const started=performance.now(); try{return original.call(this,image,...args);} finally {const elapsed=performance.now()-started;if(this.canvas instanceof HTMLCanvasElement&&!this.canvas.__sourceUrl&&this.canvas.width<700&&this.canvas.height<700)this.canvas.__sourceUrl=source;prev.totalMs+=elapsed;prev.maxCallMs=Math.max(prev.maxCallMs,elapsed);samples.set(key,prev);count++;} }; window.__drawSampleStop=()=>{proto.drawImage=original;const all=[...samples].map(([source,value])=>({source,...value,totalMs:+value.totalMs.toFixed(2),maxCallMs:+value.maxCallMs.toFixed(2)}));return {count,topByCount:all.slice().sort((a,b)=>b.count-a.count).slice(0,30),topByTime:all.slice().sort((a,b)=>b.totalMs-a.totalMs).slice(0,30)};}; })()`});
   await new Promise(r=>setTimeout(r,1600));
   console.log(JSON.stringify({drawSamples:await evaluate(`window.__drawSampleStop?.()`)}));
  }
  if (process.env.PROFILE_SKIP_DRAW_CLASS) {
   const className=process.env.PROFILE_SKIP_DRAW_CLASS;
   if (!['coin','pavement','river','sunflower'].includes(className)) throw new Error(`Unknown draw class: ${className}`);
   await send('Runtime.evaluate',{expression:`(() => { const original=CanvasRenderingContext2D.prototype.drawImage;let skipped=0;CanvasRenderingContext2D.prototype.drawImage=function(image,...args){const path=String(image?.currentSrc||image?.src||image?.__sourceUrl||'');const skip=${JSON.stringify(className)}==='coin'?path.includes('/coin_animation/'):(${JSON.stringify(className)}==='pavement'?path.includes('/pavement/'):(${JSON.stringify(className)}==='sunflower'?path.includes('/sunflower/sunflower/315.webp'):path.includes('/RIVERS/')));if(skip){skipped++;return;}return original.call(this,image,...args)};window.__skippedDraws=()=>skipped;})()`});
  }
  await send('Runtime.evaluate',{expression:`(() => { if(!${process.env.PROFILE_NO_PERF === '1'})window.__PERF__?.enable(); const s = window.__denseProbe = { frames: [], longTasks: [] }; let previous = performance.now(); const frame = t => { s.frames.push(t - previous); previous = t; requestAnimationFrame(frame); }; requestAnimationFrame(frame); new PerformanceObserver(list => { for (const item of list.getEntries()) s.longTasks.push(item.duration); }).observe({entryTypes:['longtask']}); return true; })()`});
  await send('Profiler.enable');await send('Profiler.setSamplingInterval',{interval:200});await send('Profiler.start');
  if(process.env.PROFILE_TRACE_PATH)await send('Tracing.start',{categories:'devtools.timeline,disabled-by-default-devtools.timeline,blink,cc,gpu,renderer.scheduler',transferMode:'ReturnAsStream'});
  await new Promise(r=>setTimeout(r,Number(process.env.PROFILE_DURATION_MS||12000)));
  if(process.env.PROFILE_TRACE_PATH){
   await send('Tracing.end');const trace=await tracingComplete;let chunks=[];
   for(;;){const part=await send('IO.read',{handle:trace.stream,size:1048576});chunks.push(part.base64Encoded?Buffer.from(part.data,'base64'):Buffer.from(part.data));if(part.eof)break;}
   await send('IO.close',{handle:trace.stream});fs.writeFileSync(process.env.PROFILE_TRACE_PATH,Buffer.concat(chunks));
  }
  const {profile}=await send('Profiler.stop');
  const totalHits=profile.nodes.reduce((sum,node)=>sum+(node.hitCount||0),0);
  const profileTop=profile.nodes.map(node=>({fn:node.callFrame.functionName||'(anonymous)',line:node.callFrame.lineNumber+1,hits:node.hitCount||0})).filter(node=>node.hits).sort((a,b)=>b.hits-a.hits).slice(0,20).map(node=>({...node,pct:+(100*node.hits/totalHits).toFixed(1)}));
  const metrics=await evaluate(`(() => { const s=window.__denseProbe; const frames=s.frames.slice(1).sort((a,b)=>a-b); const percentile=p=>frames[Math.min(frames.length-1,Math.floor(frames.length*p))]; return {frames:frames.length, avgMs:frames.reduce((a,b)=>a+b,0)/frames.length,p50Ms:percentile(.5),p95Ms:percentile(.95),p99Ms:percentile(.99),longTasks:s.longTasks.length,longTaskMs:s.longTasks.reduce((a,b)=>a+b,0),jsHeapMB:performance.memory?.usedJSHeapSize/1048576,canvasCount:document.querySelectorAll('canvas').length,mainCanvasAlpha:document.querySelector('canvas.cursor-grab')?.getContext('2d')?.getContextAttributes?.()?.alpha,perf:window.__PERF__?.report?.()}; })()`);
  if(process.env.PROFILE_SKIP_DRAW_CLASS)metrics.skippedDraws=await evaluate(`window.__skippedDraws?.()`);
  if (process.env.PROFILE_SCREENSHOT_PATH) {
   const capture=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
   fs.writeFileSync(process.env.PROFILE_SCREENSHOT_PATH,Buffer.from(capture.data,'base64'));
  }
  if (process.env.PROFILE_BITMAP_PROBE === '1') metrics.bitmapProbe=await evaluate(`window.__bitmapProbe?.()`);
  if (process.env.PROFILE_IMAGE_CACHE === '1') metrics.imageCache=await evaluate(`(() => { const cache=window.__IMAGE_CACHE_DEBUG__||{};const unique=new Set(Object.values(cache));let imageCount=0,canvasCount=0,decodedPixels=0;const largest=[];for(const entry of unique){if(entry instanceof HTMLImageElement){imageCount++;const pixels=entry.naturalWidth*entry.naturalHeight;decodedPixels+=pixels;largest.push({src:entry.currentSrc||entry.src,pixels});}else if(entry instanceof HTMLCanvasElement){canvasCount++;decodedPixels+=entry.width*entry.height;}}const categories={};for(const image of unique){const path=String(image.currentSrc||image.src||"");const category=path.includes("/animation/")?"animation":path.includes("/buildings/")?"buildings":path.includes("/Grid/")?"grid":"other";const entry=categories[category]||(categories[category]={count:0,pixels:0});entry.count++;entry.pixels+=(image.naturalWidth||image.width||0)*(image.naturalHeight||image.height||0);}return {keys:Object.keys(cache).length,unique:unique.size,imageCount,canvasCount,decodedPixels,categories,largest:largest.sort((a,b)=>b.pixels-a.pixels).slice(0,15)};})()`);
  await send('HeapProfiler.enable');await send('HeapProfiler.collectGarbage');
  metrics.postGcHeapMB=await evaluate(`performance.memory?.usedJSHeapSize/1048576`);
  console.log(JSON.stringify({profileBundle:process.env.PROFILE_BUNDLE_PATH||'current',cpuRate,renderScale,entered,reads,blockedWrites,errors,failed:failed.slice(-8),metrics,profileTop}));
  if(process.env.PROFILE_HEAP_SNAPSHOT_PATH){
   heapSnapshotStream=fs.createWriteStream(process.env.PROFILE_HEAP_SNAPSHOT_PATH);
   await send('HeapProfiler.takeHeapSnapshot',{reportProgress:false});
   await new Promise((resolve,reject)=>heapSnapshotStream.end(error=>error?reject(error):resolve()));
   console.log(JSON.stringify({heapSnapshotPath:process.env.PROFILE_HEAP_SNAPSHOT_PATH,heapSnapshotBytes}));
   heapSnapshotStream=null;
  }
 } else console.log(JSON.stringify({entered,reads,blockedWrites,errors,failed:failed.slice(-8),debug:await evaluate(`window.__APP_STARTUP_DEBUG__?.lastStep`)}));
 if(!entered)process.exitCode=1;
 if(process.env.PROFILE_ASSET_URLS_PATH)fs.writeFileSync(process.env.PROFILE_ASSET_URLS_PATH,JSON.stringify([...requestedAssetUrls].sort()));
 if(process.env.PROFILE_ASSET_TIMELINE_PATH)fs.writeFileSync(process.env.PROFILE_ASSET_TIMELINE_PATH,JSON.stringify(requestedAssetTimeline));
 if(recordWorld)fs.writeFileSync(worldFixturePath,JSON.stringify(worldFixture));
 await send('Page.removeScriptToEvaluateOnNewDocument',{identifier});
}finally{await send('Page.navigate',{url:'about:blank'}).catch(()=>{});await send('Fetch.disable').catch(()=>{});ws.close();await fetch(cdpBase+'/json/close/'+tab.id).catch(()=>{});}
