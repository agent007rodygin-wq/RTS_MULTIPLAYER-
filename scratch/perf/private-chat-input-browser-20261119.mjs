import fs from 'node:fs';
const tabs=await fetch('http://127.0.0.1:9340/json/list').then(r=>r.json());
const ws=new WebSocket(tabs[0].webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
let id=0;const pending=new Map();ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);}};
const send=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,m=>m.error?reject(Error(m.error.message)):resolve(m.result));ws.send(JSON.stringify({id:n,method,params}));});
const evaluate=async(expression)=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function waitFor(expression){for(let i=0;i<100;i++){if(await evaluate(expression))return;await sleep(150);}throw Error('wait failed: '+expression);}
const results=[];
try{
 for(const [width,height] of [[1280,800],[844,390],[390,844],[320,640]]){
  await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
  await send('Page.navigate',{url:`http://127.0.0.1:3011/scratch/perf/private-chat-fixture.html?qa=${width}-${Date.now()}`});
  await waitFor(`!!document.querySelector('[data-private-chat-dialog]')&&getComputedStyle(document.querySelector('[data-private-chat-dialog]')).display==='flex'`);
  const bounds=await evaluate(`(()=>{const d=document.querySelector('[data-private-chat-dialog]').getBoundingClientRect(),f=document.querySelector('[data-private-chat-composer]'),input=f.querySelector('input[type=text]').getBoundingClientRect(),btn=f.querySelector('button[aria-label]').getBoundingClientRect();const side=s=>{const row=document.querySelector('[data-message-side='+s+']'),r=row.getBoundingClientRect(),b=row.children[1].getBoundingClientRect();return {left:b.left-r.left,right:r.right-b.right}};return {dialog:{x:d.x,y:d.y,w:d.width,h:d.height},inputWidth:input.width,buttonRight:btn.right,self:side('self'),other:side('other')}})()`);
  const b=bounds.dialog;if(b.x<0||b.y<0||b.x+b.w>width+1||b.y+b.h>height+1||bounds.buttonRight>b.x+b.w||bounds.inputWidth<45||bounds.self.right>40||bounds.other.left>40)throw Error('layout failed '+JSON.stringify(bounds));
  const decoration=await evaluate(`(()=>{const row=document.querySelector('[data-message-side=self]'),check=row.querySelector('[aria-label="Прочитано"]'),actions=row.querySelector('[data-message-actions]'),smile=actions.querySelector('[title="Поставить реакцию"]'),reply=actions.querySelector('[title="Ответить на сообщение"]'),s=smile.getBoundingClientRect(),r=reply.getBoundingClientRect();return {checkSize:getComputedStyle(check).fontSize,checkColor:getComputedStyle(check).color,smileSize:getComputedStyle(smile).fontSize,smileAbove:s.bottom<=r.top,centerAligned:Math.abs(s.x+s.width/2-r.x-r.width/2)<1}})()`);
  if(decoration.checkSize!=='14px'||decoration.checkColor!=='rgb(217, 70, 239)'||decoration.smileSize!=='12px'||!decoration.smileAbove||!decoration.centerAligned)throw Error('chat decoration failed '+JSON.stringify(decoration));
  const before=await evaluate(`window.__chatQA.parentRenders`);const historyBefore=await evaluate(`window.__chatQA.historyTextReads`);
  await evaluate(`document.querySelector('input[placeholder^="Написать"]').focus()`);
  for(const char of 'Тест ожидания')await send('Input.insertText',{text:char});
  for(let j=0;j<5;j++){await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Backspace',code:'Backspace',windowsVirtualKeyCode:8});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Backspace',code:'Backspace',windowsVirtualKeyCode:8});}
  if(await evaluate(`window.__chatQA.historyTextReads`)!==historyBefore)throw Error('private history rerendered while editing');
  const after=await evaluate(`window.__chatQA.parentRenders`);if(before!==after)throw Error('typing rerendered parent');
  await evaluate(`(()=>{const b=document.querySelector('button[aria-label="Отправить письмо"]');b.click();b.click()})()`);
  await waitFor(`window.__chatQA.phase==='stale-snapshot'`);
  const stale=await evaluate(`({count:document.querySelectorAll('#private-message-outgoing-1').length,sends:window.__chatQA.sendCount})`);if(stale.count!==1||stale.sends!==1)throw Error('optimistic duplicate/disappearance');
  await evaluate(`(()=>{const e=document.querySelector('input[placeholder^="Написать"]');e.focus();e.select()})()`);await send('Input.insertText',{text:'Следующее'});
  await waitFor(`window.__chatQA.phase==='confirmed'`);
  const ack=await evaluate(`({count:document.querySelectorAll('#private-message-outgoing-1').length,draft:document.querySelector('input[placeholder^="Написать"]').value})`);if(ack.count!==1||ack.draft!=='Следующее')throw Error('ack lost draft or duplicated');
  await evaluate(`window.__chatQA.failNext=true;document.querySelector('button[aria-label="Отправить письмо"]').click()`);await waitFor(`window.__chatQA.phase==='failed'`);await sleep(30);
  const failed=await evaluate(`({count:document.querySelectorAll('#private-message-outgoing-2').length,draft:document.querySelector('input[placeholder^="Написать"]').value})`);if(failed.count!==0||failed.draft!=='Следующее')throw Error('failure did not preserve draft');
  await evaluate(`document.querySelector('#private-message-other-initial [title="Ответить на сообщение"]').click()`);await waitFor(`!!document.querySelector('[aria-label="Отменить ответ"]')`);
  if(width===1280||width===390){const shot=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(`/tmp/private-chat-alignment-${width}.png`,Buffer.from(shot.data,'base64'));}
  await evaluate(`window.__chatQA.switchConversation()`);await waitFor(`document.querySelector('input[placeholder^="Написать"]').value===''`);
  results.push({width,height,bounds,decoration,parentRendersDuringTyping:after-before,stale,ack,failed});console.log(JSON.stringify(results.at(-1)));
 }
 fs.writeFileSync('/tmp/private-chat-browser-results.json',JSON.stringify(results,null,2));
}finally{ws.close();}
