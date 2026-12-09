import fs from 'node:fs';
const tabs=await fetch('http://127.0.0.1:9340/json/list').then(r=>r.json());
const ws=new WebSocket(tabs[0].webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
let id=0;const pending=new Map();ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);}};
const send=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,m=>m.error?reject(Error(m.error.message)):resolve(m.result));ws.send(JSON.stringify({id:n,method,params}));});
const evaluate=async(expression)=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function waitFor(expression){for(let i=0;i<100;i++){if(await evaluate(expression))return;await sleep(150);}throw Error('wait failed: '+expression);}
try{
 await send('Page.navigate',{url:'http://127.0.0.1:3011/scratch/perf/public-chat-input-fixture.html'});
 await waitFor(`!!document.querySelector('input[placeholder^="Напишите"]')`);await sleep(300);
 const before=await evaluate(`({...window.__inputQA})`);
 await evaluate(`document.querySelector('input[placeholder^="Напишите"]').focus()`);
 for(const c of 'Текстдляпроверкиввода')await send('Input.insertText',{text:c});
 for(let i=0;i<10;i++){await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Backspace',code:'Backspace',windowsVirtualKeyCode:8});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Backspace',code:'Backspace',windowsVirtualKeyCode:8});}
 const edited=await evaluate(`({...window.__inputQA})`);if(edited.rootRenders!==before.rootRenders||edited.messageRenders!==before.messageRenders)throw Error('typing rerendered root/history');
 const expected=await evaluate(`document.querySelector('input[placeholder^="Напишите"]').value`);await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});await sleep(50);if(await evaluate(`window.__inputQA.sent.at(-1)`)!==expected)throw Error('stale sent text');
 console.log(JSON.stringify({before,after:await evaluate(`({...window.__inputQA})`),draft:await evaluate(`document.querySelector('input[placeholder^="Напишите"]').value`)}));
}finally{ws.close();}
