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
 for(const mode of ['before','after']){
 await send('Page.navigate',{url:'http://127.0.0.1:3011/scratch/perf/private-row-render-fixture.html?'+mode});await waitFor(`!!document.querySelector('input[placeholder^="Написать"]')`);await sleep(200);
 const start=await evaluate(`window.__rowQA.reads`);
 for(let i=0;i<8;i++){
  await evaluate(`document.querySelector('.private-chat-scrollbar').scrollTop-=180`);await sleep(20);
  const point=await evaluate(`(()=>{const d=document.querySelector('[data-private-chat-dialog]').getBoundingClientRect();return{x:d.x+180,y:d.y+200}})()`);
  await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:point.x,y:point.y});await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:point.x-160,y:point.y});await sleep(20);
 }
 const afterScroll=await evaluate(`window.__rowQA.reads`);
 await evaluate(`document.querySelector('input[placeholder^="Написать"]').focus()`);await send('Input.insertText',{text:'Проверка отправки'});const beforeSend=await evaluate(`window.__rowQA.reads`);await evaluate(`document.querySelector('[aria-label="Отправить письмо"]').click()`);await sleep(200);const afterSend=await evaluate(`window.__rowQA.reads`);
 if(mode==='after'){const imageBefore=await evaluate(`window.__rowQA.reads`);await evaluate(`window.__rowQA.addTemporaryImage()`);await waitFor(`!!document.querySelector('#private-message-image img[alt="Изображение"]')`);await waitFor(`document.querySelector('#private-message-image')?.textContent.includes('Изображение удалено (срок 10 мин истек)')`);if(await evaluate(`window.__rowQA.reads`)!==imageBefore)throw Error('image expiry rerendered text-only rows');}
 const result={mode,oldRowReadsDuringScroll:afterScroll-start,oldRowReadsDuringSend:afterSend-beforeSend,sends:await evaluate(`window.__rowQA.sends`)};console.log(JSON.stringify(result));if(mode==='after'&&(result.oldRowReadsDuringScroll!==0||result.oldRowReadsDuringSend!==0||result.sends!==1))throw Error('old message rows rerendered');
 }
}finally{await send('Emulation.setCPUThrottlingRate',{rate:1});ws.close();}
