import {createPrivateNotificationSound} from '../../src/game/chat/privateNotificationSound.js';
import React,{useState,useMemo,useCallback,useRef,useEffect} from 'react';
import {createRoot} from 'react-dom/client';
import {PrivateChatWorkspace,type PrivateConversation} from '../../src/components/game/PrivateChatWorkspace';
const qa=(window as any).__workspaceQA={rootRenders:0,readCalls:[],sent:[],mapClicks:0,deleteCalls:[]};
const avatar='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><defs><linearGradient id="a" x2="0" y2="1"><stop stop-color="#fb923c"/><stop offset=".5" stop-color="#fde68a"/><stop offset="1" stop-color="#0284c7"/></linearGradient></defs><rect width="48" height="48" rx="12" fill="url(#a)"/></svg>');
const users={a:{uid:'a',name:'Aelita Sun',avatar},b:{uid:'b',name:'Другой игрок',avatar},c:{uid:'c',name:'Третий игрок',avatar}};
const initial=[{id:'self-2',chatId:'a_self',senderId:'self',receiverId:'a',text:'Второе сообщение для реакции',timestamp:3,read:true,messageType:'mail'},{id:'self-1',chatId:'a_self',senderId:'self',receiverId:'a',participants:['a','self'],text:'Светящиеся галочки на фиолетовом фоне',timestamp:1,read:true,messageType:'mail'},
 {id:'a-1',chatId:'a_self',senderId:'a',receiverId:'self',participants:['a','self'],senderName:'Aelita Sun',text:'Переписка остаётся на месте',timestamp:2,read:true,messageType:'mail'}];
function Harness(){
 qa.rootRenders++;
 const [owner,setOwner]=useState('self');const ownerRef=useRef(owner);ownerRef.current=owner;const [requestOwner,setRequestOwner]=useState('self');const user=useMemo(()=>({uid:owner}),[owner]);
 const [target,setTarget]=useState<string|null>(null);const [open,setOpen]=useState(false);const [request,setRequest]=useState(1);const [messages,setMessages]=useState<any[]>(initial);
 const sound=useRef<any>(null);useEffect(()=>{const player=createPrivateNotificationSound({getVolume:()=>.5});sound.current=player;const unlock=()=>player.unlock();window.addEventListener('pointerdown',unlock);return()=>{window.removeEventListener('pointerdown',unlock);player.dispose();};},[]);useEffect(()=>{sound.current?.observe(owner,messages);},[owner,messages]);
 qa.replay=()=>setMessages(prev=>[...prev]);
 const activate=useCallback((c:PrivateConversation)=>{setRequestOwner(ownerRef.current);setTarget(c.targetId);setOpen(true);setRequest(x=>x+1);},[]);
 const send=useCallback(async(c:PrivateConversation,text:string)=>{qa.sent.push({target:c.targetId,text});setMessages(prev=>[...prev,{id:'out-'+Date.now(),chatId:[c.targetId,'self'].sort().join('_'),senderId:'self',receiverId:c.targetId,text,timestamp:Date.now(),read:false,messageType:'mail'}]);return true;},[]);
 const read=useCallback(async(ids:string[])=>{qa.readCalls.push(ids);await new Promise(r=>setTimeout(r,30));setMessages(prev=>prev.map(m=>ids.includes(String(m.id))?{...m,read:true}:m));},[]);
 qa.open=(id:string)=>activate({targetId:id,chatId:[id,'self'].sort().join('_'),mode:'mail',anonymous:false});
 qa.incoming=(id:string,count=1)=>setMessages(prev=>[...prev,...Array.from({length:count},(_,i)=>({id:'in-'+id+'-'+Date.now()+'-'+i,chatId:[id,'self'].sort().join('_'),senderId:id,receiverId:'self',text:'Новое сообщение '+i,timestamp:Date.now()+i,read:false,messageType:'mail'}))]);
 qa.loadHistory=()=>setMessages(prev=>[...prev,...Array.from({length:250},(_,i)=>({...initial[i%2],id:'history-'+i,timestamp:i+3,text:'История сообщения '+i+' для проверки прокрутки',read:true}))]);
 qa.reactTo=(id:string,users=['a'])=>setMessages(prev=>prev.map(m=>m.id===id?{...m,reactions:{heart:users}}:m));
 qa.switchAccount=()=>setOwner('other-account');
 return <><span id="css-ready" className="fixed max-w-lg opacity-0 pointer-events-none"/><button id="map-target" style={{position:'fixed',left:0,top:0,width:80,height:70}} onClick={()=>qa.mapClicks++}>Карта</button>
 <PrivateChatWorkspace key={owner} openRequestId={request} onActivateConversation={activate} onSendConversationMessage={send} onMarkMessagesRead={read} isPlayerOnline={()=>true}
 isOpen={open&&requestOwner===owner} onClose={()=>setOpen(false)} activePrivateChat={target} activePrivateChatId={target?[target,'self'].sort().join('_'):null} chatMode="mail" allUsers={users} privateMessages={messages} messagesReady user={user} onDeleteMessage={async(id,scope)=>{qa.deleteCalls.push({id,scope});setMessages(prev=>prev.filter(m=>m.id!==id));}} playerName="Я" playerAvatar={avatar}/></>;
}
createRoot(document.getElementById('root')!).render(<Harness/>);
