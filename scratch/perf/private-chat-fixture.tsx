// Isolated browser QA; no real chat messages or account writes.
import React, {useState,useRef,useCallback} from 'react';
import {createRoot} from 'react-dom/client';
import {PrivateChatModal} from '../../src/components/game/ChatModals';
import {mergePrivateMessageSnapshot} from '../../src/game/chat/privateMessageSync.js';
const user={uid:'self'};
const users={other:{uid:'other',name:'Собеседник',clanId:1},second:{uid:'second',name:'Другой собеседник'}};
const initial=[
 {id:'self-initial',chatId:'other_self',senderId:'self',receiverId:'other',text:'Моё сообщение — справа',timestamp:100,read:true,participants:['self','other'],messageType:'mail',senderName:'Я'},
 {id:'other-initial',chatId:'other_self',senderId:'other',receiverId:'self',text:'Собеседник — слева',timestamp:200,read:true,participants:['self','other'],messageType:'mail',senderName:'Собеседник'},
];
const qa=(window as any).__chatQA={parentRenders:0,sendCount:0,phase:'idle',failNext:false,deleteFail:false,deleteCalls:0,mapClicks:0};
Object.defineProperty(initial[0],'text',{enumerable:true,configurable:true,get(){qa.historyTextReads=(qa.historyTextReads||0)+1;return 'Моё сообщение — справа';}});
function Harness(){
 qa.parentRenders++;
 const [messages,setMessages]=useState(initial);
 const [target,setTarget]=useState('other');
 const [open,setOpen]=useState(true);
 const pending=useRef(new Map());const server=useRef(initial);
 qa.setOpen=setOpen;
 qa.loadHistory=()=>{const history=Array.from({length:250},(_,i)=>({...initial[i%2],id:'history-'+i,timestamp:100+i,text:'Сообщение '+i+' с текстом для проверки прокрутки.'}));server.current=history;setMessages(history);};
 qa.appendReceived=()=>setMessages(previous=>[...previous,{...initial[1],id:'received-next',text:'Новое сообщение',timestamp:Date.now()}]);
 qa.loadLongMessages=()=>setMessages(initial.map((m,i)=>({...m,text:i?'ответ':'x'.repeat(500),replyToId:i?'self-initial':'other-initial',replyToText:'Длинная цитата '.repeat(80),replyToSenderName:'Собеседник'})));
 qa.switchConversation=()=>setTarget('second');
 const send=useCallback(async(text,image,reply)=>{
  qa.sendCount++;const id=`outgoing-${qa.sendCount}`;const now=Date.now();
  const message={id,chatId:'other_self',senderId:'self',receiverId:'other',text,timestamp:now,read:false,participants:['self','other'],messageType:'mail',replyToId:reply?.id,replyToText:reply?.text};
  pending.current.set(id,message);setMessages(prev=>[...prev,message]);qa.phase='optimistic';
  await new Promise(r=>setTimeout(r,80));
  setMessages(prev=>mergePrivateMessageSnapshot(prev,server.current,pending.current));qa.phase='stale-snapshot';
  await new Promise(r=>setTimeout(r,1000));
  if(qa.failNext){qa.failNext=false;pending.current.delete(id);setMessages(prev=>prev.filter(m=>m.id!==id));qa.phase='failed';return false;}
  const confirmed={...message,timestamp:now+100,read:true};server.current=[...server.current,confirmed];
  setMessages(prev=>mergePrivateMessageSnapshot(prev,server.current,pending.current));qa.phase='confirmed';return true;
 },[]);
 const remove=useCallback(async(id,scope)=>{
  qa.deleteCalls++;if(qa.deleteFail)throw Error('failed');
  server.current=server.current.filter(m=>m.id!==id);
  setMessages(previous=>previous.filter(m=>m.id!==id));
 },[]);
 const react=useCallback((id,reaction)=>setMessages(prev=>prev.map(m=>m.id===id?{...m,reactions:{[reaction]:['self']}}:m)),[]);
 return <><button id="map-qa" style={{position:"fixed",left:0,top:0,width:80,height:80}} onClick={()=>qa.mapClicks++}>Map</button><PrivateChatModal isOpen={open} onClose={()=>setOpen(false)} activePrivateChat={target} activePrivateChatId={`self_${target}`} allUsers={users} privateMessages={messages as any} user={user} playerAvatar={null} playerName="Моё имя" onSendPrivateMessage={send} onToggleReaction={react} onDeleteMessage={remove} chatMode="mail" /></>;
}
createRoot(document.getElementById('root')!).render(<Harness/>);
