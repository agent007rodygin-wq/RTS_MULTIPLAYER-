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
  await send('Page.navigate',{url:'http://127.0.0.1:3011/scratch/perf/profile-input-fixture.html?'+(mode==='before'?'before':'after')});await waitFor(`!!document.querySelector('input[type=text]')`);await sleep(100);
  const before=await evaluate(`window.__profileQA.rootRenders`);await evaluate(`document.querySelector('input[type=text]').focus()`);
  for(const c of 'тестбыстроговвода')await send('Input.insertText',{text:c});
  for(let j=0;j<8;j++){await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Backspace',code:'Backspace',windowsVirtualKeyCode:8});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Backspace',code:'Backspace',windowsVirtualKeyCode:8});}
  const expected=await evaluate(`document.querySelector('input[type=text]').value`);await evaluate(`([...document.querySelectorAll('button')].find(b=>b.textContent==='Сменить')).click()`);
  const after=await evaluate(`window.__profileQA.rootRenders`),submitted=await evaluate(`window.__profileQA.submitted`);if(submitted!==expected)throw Error('profile submit stale');if(mode==='after'&&after!==before)throw Error('profile typing rerendered root');console.log(JSON.stringify({mode,extraRootRenders:after-before,currentTextSubmitted:true}));
 }
}finally{await send('Emulation.setCPUThrottlingRate',{rate:1});ws.close();}
