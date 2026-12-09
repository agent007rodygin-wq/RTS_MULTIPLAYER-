import fs from 'node:fs';
const builtJs=fs.readFileSync('dist/'+fs.readFileSync('dist/index.html','utf8').match(/src="\/([^"]+\.js)"/)[1]);
const inventory={10001:0,10013:30,10032:5};
const record={id:'startupfixture1',collectionId:'_pb_users_auth_',collectionName:'users',name:'Startup Fixture',username:'startupfixture1',email:'fixture@example.invalid',verified:true,gold:100,rubies:10,level:1,glory:0,energy:500,reputation:1,inventory,lastX:950,lastY:981,tutorialCompleted:true,townHallTutorialCompleted:true,data:{lastX:950,lastY:981,inventory,tutorialCompleted:true,townHallTutorialCompleted:true,achievements:[],claimedAchievements:[]}};
const token=Buffer.from('{}').toString('base64url')+'.'+Buffer.from(JSON.stringify({id:record.id,exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.synthetic-not-a-valid-server-signature';
const tab=await fetch('http://127.0.0.1:9340/json/new?about:blank',{method:'PUT'}).then(r=>r.json());
const ws=new WebSocket(tab.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
let id=0;const pending=new Map(),errors=[],failed=[];let blockedWrites=0,reads=0;
const send=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,m=>m.error?reject(Error(m.error.message)):resolve(m.result));ws.send(JSON.stringify({id:n,method,params}));});
const fulfill=(requestId,body,status=200)=>send('Fetch.fulfillRequest',{requestId,responseCode:status,responseHeaders:[{name:'Content-Type',value:'application/json'},{name:'Access-Control-Allow-Origin',value:'*'},{name:'Access-Control-Allow-Headers',value:'authorization,content-type'},{name:'Access-Control-Allow-Methods',value:'GET,POST,PATCH,DELETE,OPTIONS'}],body:Buffer.from(JSON.stringify(body)).toString('base64')});
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);return;}if(m.method==='Page.javascriptDialogOpening')void send('Page.handleJavaScriptDialog',{accept:true});if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);
 if(m.method==='Fetch.requestPaused')void(async()=>{const {requestId,request}=m.params;const url=new URL(request.url);try{
  if(/^\/assets\/index-.*\.js$/.test(url.pathname)){await send('Fetch.fulfillRequest',{requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:'text/javascript'}],body:builtJs.toString('base64')});return;}
  if(!url.pathname.startsWith('/api/')){await send('Fetch.continueRequest',{requestId});return;}
  if(request.method==='OPTIONS'){await fulfill(requestId,{},204);return;}
  if(url.pathname==='/api/collections/users/auth-refresh'){await fulfill(requestId,{token,record});return;}
  if(request.method!=='GET'){blockedWrites++;await fulfill(requestId,{message:'Read-only synthetic fixture: mutation blocked'},503);return;}
  if(url.pathname==='/api/realtime'){await fulfill(requestId,{message:'Synthetic fixture: SSE disabled'},503);return;}
  if(url.pathname==='/api/collections/users/records/'+record.id){await fulfill(requestId,record);return;}
  if(url.pathname==='/api/collections/users/records'&&(url.searchParams.get('filter')||'').includes(record.id)){await fulfill(requestId,{page:1,perPage:1,totalItems:1,totalPages:1,items:[record]});return;}
  if(url.pathname.startsWith('/api/collections/private_messages/')){await fulfill(requestId,{page:1,perPage:200,totalItems:0,totalPages:0,items:[]});return;}
  reads++;await send('Fetch.continueRequest',{requestId,headers:Object.entries(request.headers).filter(([name])=>name.toLowerCase()!=='authorization').map(([name,value])=>({name,value}))});
 }catch(error){failed.push({path:url.pathname,error:String(error).slice(0,120)});await fulfill(requestId,{message:'fixture read failed'},503).catch(()=>{});}})();};
const evaluate=async expression=>(await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})).result.value;
try{
 await send('Page.enable');await send('Runtime.enable');await send('Fetch.enable',{patterns:[{urlPattern:'*',requestStage:'Request'}]});
 const {identifier}=await send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin==='https://basingsecryptocity.duckdns.org'){localStorage.clear();localStorage.setItem('pocketbase_auth',${JSON.stringify(JSON.stringify({token,model:record}))});localStorage.setItem('startupDebug','1');Object.defineProperty(navigator,'connection',{configurable:true,value:{saveData:true}});}`});
 await send('Page.navigate',{url:'https://basingsecryptocity.duckdns.org/#950,981'});
 let entered=false;
 for(let i=0;i<120;i++){
  await new Promise(r=>setTimeout(r,500));
  const state=await evaluate(`({loading:!!document.querySelector('h1')?.textContent?.toLowerCase().includes('game loading'),percent:document.body?.innerText.match(/Loading\\.\\.\\. (\\d+)%/i)?.[1],lastStep:window.__APP_STARTUP_DEBUG__?.lastStep,events:window.__APP_STARTUP_DEBUG__?.events?.slice(-3).map(x=>x.step)})`);
  if(i%10===0)console.log(JSON.stringify({elapsed:(i+1)/2,...state,reads,blockedWrites,errors:errors.slice(-2)}));
  if(state&&!state.loading&&i>4){entered=true;break;}
 }
 console.log(JSON.stringify({entered,reads,blockedWrites,errors,failed:failed.slice(-8),debug:await evaluate(`window.__APP_STARTUP_DEBUG__?.lastStep`)}));
 if(!entered)process.exitCode=1;
 await send('Page.removeScriptToEvaluateOnNewDocument',{identifier});
}finally{await send('Page.navigate',{url:'about:blank'}).catch(()=>{});await send('Fetch.disable').catch(()=>{});ws.close();await fetch('http://127.0.0.1:9340/json/close/'+tab.id).catch(()=>{});}
