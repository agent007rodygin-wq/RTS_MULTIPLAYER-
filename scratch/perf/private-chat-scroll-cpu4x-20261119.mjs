import fs from 'node:fs';
const tabs=await fetch('http://127.0.0.1:9340/json/list').then(r=>r.json());
const ws=new WebSocket(tabs[0].webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
let id=0;const pending=new Map();ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);}};
const send=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,m=>m.error?reject(Error(m.error.message)):resolve(m.result));ws.send(JSON.stringify({id:n,method,params}));});
const evaluate=async(expression)=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function waitFor(expression){for(let i=0;i<100;i++){if(await evaluate(expression))return;await sleep(150);}throw Error('wait failed: '+expression);}
await send('Emulation.setCPUThrottlingRate',{rate:4});
try{
 for(const [width,height]of[[1280,800],[844,390],[390,844]]){
  await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});await send('Page.navigate',{url:'http://127.0.0.1:3011/scratch/perf/private-chat-fixture.html?scroll='+Date.now()});await waitFor(`!!window.__chatQA?.loadHistory`);
  await evaluate(`window.__chatQA.setOpen(false);window.__chatQA.loadHistory();window.__scrollQA=[];const old=Element.prototype.scrollTo;Element.prototype.scrollTo=function(options){window.__scrollQA.push(options?.behavior);return old.call(this,options)};`);await sleep(100);
  await evaluate(`window.__chatQA.setOpen(true)`);await waitFor(`!!document.querySelector('[data-private-chat-composer]')`);await sleep(30);
  const opened=await evaluate(`(()=>{const c=document.querySelector('.private-chat-scrollbar');return {remaining:c.scrollHeight-c.scrollTop-c.clientHeight,calls:window.__scrollQA.slice(),blur:getComputedStyle(document.querySelector('[data-private-chat-overlay]')).backdropFilter}})()`);
  if(opened.remaining>2||opened.calls.includes('smooth')||opened.blur!=='none')throw Error('animated/unfinished initial scroll '+JSON.stringify(opened));
  await evaluate(`document.querySelector('.private-chat-scrollbar').scrollTop=1000`);await sleep(100);await evaluate(`document.querySelector('[aria-label="Свернуть чат"]').click()`);await sleep(30);await evaluate(`document.querySelector('[aria-label="Развернуть чат"]').click()`);await sleep(50);if(Math.abs(await evaluate(`document.querySelector('.private-chat-scrollbar').scrollTop`)-1000)>2)throw Error('collapsed reading offset lost');
  await evaluate(`document.querySelector('.private-chat-scrollbar').scrollTop=0`);await sleep(100);await evaluate(`window.__chatQA.appendReceived()`);await sleep(50);
  if(await evaluate(`document.querySelector('.private-chat-scrollbar').scrollTop`)>2)throw Error('incoming message stole history scroll position');
  await evaluate(`document.querySelector('[aria-label="Перейти к последнему сообщению"]').click()`);await sleep(30);if(!await evaluate(`window.__scrollQA.includes('smooth')`))throw Error('manual smooth scroll lost');
  console.log(JSON.stringify({width,height,opened,historyPositionPreserved:true,manualSmooth:true}));
 }
}finally{await send('Emulation.setCPUThrottlingRate',{rate:1});ws.close();}
