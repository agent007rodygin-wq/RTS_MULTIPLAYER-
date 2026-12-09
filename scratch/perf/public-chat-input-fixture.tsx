import{createChatDraftStore}from'../../src/game/chat/chatDraftStore.js';
import React,{useState,useRef} from 'react';import{createRoot}from'react-dom/client';import{ChatPanel}from'../../src/components/game/ChatPanel';
const qa=(window as any).__inputQA={rootRenders:0,messageRenders:0,sent:[]};
const messages=Array.from({length:150},(_,i)=>({id:i,sender:'Player',senderId:'other',text:'Проверка истории '+i,type:'normal',timestamp:1000+i,tab:'general'}));
function Harness(){qa.rootRenders++;const[draft]=useState(()=>createChatDraftStore());const setText=draft.set;const scroll=useRef(null);
return <ChatPanel {...{chatCollapseState:'open',setChatCollapseState(){},activeChatTab:'general',onSwitchChatTab(){},isBanned:()=>false,banEndTime:0,sheriffId:null,deputies:[],user:{uid:'self'},chatOpen:true,isInClan:false,chatMessagesRef:scroll,handleChatScroll(){},orderedChatMessages:messages,uiText:s=>s,getUserLevel:()=>1,getLevelIcon:()=>'',handleChatUserClick(){},renderMessageText:s=>{qa.messageRenders++;return s},handleSectorTeleport(){},onlineUsers:{},playerName:'Self',allUsers:{},showEmojiPicker:false,setShowEmojiPicker(){},KOLOBOK_EMOJIS:[],handleEmojiClick(){},chatDraftStore:draft,setChatInput:setText,handleSendMessage:()=>qa.sent.push(draft.getSnapshot()),handleSendLocation(){},isLocationCooldown:false} as any}/>;
}createRoot(document.getElementById('root')!).render(<Harness/>);
