import React,{useState,useMemo,useRef} from 'react';
import {createRoot} from 'react-dom/client';
import {ChatPanel,type ChatMessage,type ChatTab} from '../../src/components/game/ChatPanel';
import {createChatDraftStore} from '../../src/game/chat/chatDraftStore.js';
import {KOLOBOK_EMOJIS} from '../../src/game/chat/chatEmojis';
import {isChatMessageVisible} from '../../src/game/chat/systemMessageRouting.js';
const qa=(window as any).__publicQA={rootRenders:0,deleteCalls:[],sent:[]};
const initial:ChatMessage[]=Array.from({length:15},(_,i)=>({id:`history-${i}`,sender:i%2?'Друг':'Я',senderId:i%2?'other':'self',text:`Сообщение ${i} для проверки ответов и прокрутки`,type:'normal',timestamp:i,tab:'general'}));
function Harness(){
 qa.rootRenders++;
 const store=useMemo(()=>createChatDraftStore(''),[]);
 const [collapse,setCollapse]=useState<'open'|'tabs'|'button'>('open');const [tab,setTab]=useState<ChatTab>('general');const [messages,setMessages]=useState(initial);const [emoji,setEmoji]=useState(false);const ref=useRef<HTMLDivElement>(null);
 qa.incoming=(tab:ChatTab)=>setMessages(prev=>[...prev,{id:`in-${tab}-${Date.now()}`,sender:'Друг',senderId:'other',text:'Новое сообщение '+tab,type:'normal',timestamp:Date.now(),tab}]);
 qa.collapse=setCollapse;qa.draft=()=>store.getSnapshot();qa.replay=()=>setMessages(prev=>[...prev]);
 const render=(text:string)=>text.split(/(\[:.*?:\])/g).map((part,i)=>{const item=KOLOBOK_EMOJIS.find(e=>e.code===part);return item?<img key={i} src={item.url} style={{width:item.isSticker?64:32,height:item.isSticker?64:32}}/>:part;});
 return <><span id="css-ready" className="max-w-lg"/><button id="map-target" style={{position:'fixed',right:0,top:0}}>Карта</button><ChatPanel chatCollapseState={collapse} setChatCollapseState={setCollapse} activeChatTab={tab} onSwitchChatTab={setTab} isBanned={()=>false} banEndTime={0} sheriffId={null} deputies={[]} user={{uid:'self'}} chatOpen={collapse==='open'} isInClan={true} chatMessagesRef={ref} handleChatScroll={()=>{}} orderedChatMessages={messages.filter(m=>isChatMessageVisible(m,tab,1))} allChatMessages={messages} messagesReady uiText={s=>s} getUserLevel={()=>1} getLevelIcon={()=>'/Chat/icons/smiley.webp'} handleChatUserClick={()=>{}} renderMessageText={render} handleSectorTeleport={()=>{}} onlineUsers={{general:[{uid:'other',name:'Друг'},{uid:'self',name:'Я'}]}} playerName="Я" allUsers={{}} showEmojiPicker={emoji} setShowEmojiPicker={setEmoji} KOLOBOK_EMOJIS={KOLOBOK_EMOJIS} handleEmojiClick={code=>{store.set(prev=>prev+code+' ');setEmoji(false);}} chatDraftStore={store} setChatInput={store.set} handleSendMessage={async(type,replyTo)=>{const text=store.getSnapshot();if(!text.trim())return false;qa.sent.push({text,replyTo});setMessages(prev=>[...prev,{id:'sent-'+Date.now(),sender:'Я',senderId:'self',text,type,timestamp:Date.now(),tab,replyTo}]);store.set('');return true;}} handleSendLocation={()=>{qa.location=store.getSnapshot();store.set('');}} isLocationCooldown={false} onDeleteMessage={async(id,scope)=>{qa.deleteCalls.push({id,scope});setMessages(prev=>prev.filter(m=>m.id!==id));}} /></>;
}
createRoot(document.getElementById('root')!).render(<Harness/>);
