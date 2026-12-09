import React, {useEffect, useMemo, useState, useCallback, useRef} from 'react';
import {PrivateChatModal, type PrivateChatModalProps} from './ChatModals';
import {conversationKey, openChatWindow, setChatWindowCollapsed, closeChatWindow, getMinimizedSlot} from '../../game/chat/privateChatWindows.js';

export interface PrivateConversation {targetId:string; chatId:string|null; mode:'mail'|'private'; anonymous:boolean}
interface ChatWindow extends PrivateConversation {key:string; collapsed:boolean; slot:number}
interface WorkspaceProps extends Omit<PrivateChatModalProps,'onSendPrivateMessage'|'onSendVoice'|'targetUserIsOnline'> {
    openRequestId:number;
    onActivateConversation:(conversation:PrivateConversation)=>void;
    onSendConversationMessage:(conversation:PrivateConversation,...args:Parameters<PrivateChatModalProps['onSendPrivateMessage']>)=>Promise<boolean>;
    onSendConversationVoice:(conversation:PrivateConversation,...args:Parameters<NonNullable<PrivateChatModalProps['onSendVoice']>>)=>Promise<boolean>;
    isPlayerOnline:(id:string)=>boolean;
}
// Each keyed instance owns its draft, scroll position, appearance and drag state.
const ConversationWindow:React.FC<{item:ChatWindow; shared:WorkspaceProps; restore:(item:ChatWindow)=>void; collapse:(key:string,value:boolean)=>void; close:(item:ChatWindow)=>void}> = ({item,shared,restore,collapse,close}) => {
    const send=useCallback((...args:Parameters<PrivateChatModalProps['onSendPrivateMessage']>)=>shared.onSendConversationMessage(item,...args),[shared.onSendConversationMessage,item]);
    const sendVoice=useCallback((...args:Parameters<NonNullable<PrivateChatModalProps['onSendVoice']>>)=>shared.onSendConversationVoice(item,...args),[shared.onSendConversationVoice,item]);
    const slot=useMemo(()=>getMinimizedSlot(item.slot,window.innerWidth,window.innerHeight),[item.slot]);
    const toggle=useCallback((value:boolean)=>value?collapse(item.key,true):restore(item),[collapse,restore,item]);
    const dismiss=useCallback(()=>close(item),[close,item]);
    return <PrivateChatModal {...shared} isOpen activePrivateChat={item.targetId} activePrivateChatId={item.chatId}
        chatMode={item.mode} isAnonymousMessage={item.anonymous} collapsed={item.collapsed} minimizedPosition={slot}
        onCollapsedChange={toggle} onClose={dismiss}
        onSendPrivateMessage={send} onSendVoice={sendVoice} targetUserIsOnline={shared.isPlayerOnline(item.targetId)} />;
};
export const PrivateChatWorkspace:React.FC<WorkspaceProps> = props => {
    const [windows,setWindows]=useState<ChatWindow[]>([]);
    const current:PrivateConversation={targetId:props.activePrivateChat||'',chatId:props.activePrivateChatId||null,mode:props.chatMode||'mail',anonymous:Boolean(props.isAnonymousMessage||props.chatMode==='private'||props.activePrivateChatId?.endsWith('_anon')||props.activePrivateChat==='anonymous')};
    const key=conversationKey(current);
    const latest=useRef({props,key});latest.current={props,key};
    useEffect(()=>{
        if(props.isOpen&&current.targetId)setWindows(previous=>openChatWindow(previous,current));
    },[props.isOpen,props.openRequestId,key]);
    const restore=useCallback((item:ChatWindow)=>{
        setWindows(previous=>setChatWindowCollapsed(previous,item.key,false));
        latest.current.props.onActivateConversation(item);
    },[]);
    const collapse=useCallback((key:string,value:boolean)=>setWindows(previous=>setChatWindowCollapsed(previous,key,value)),[]);
    const close=useCallback((item:ChatWindow)=>{
        setWindows(previous=>closeChatWindow(previous,item.key));
        if(item.key===latest.current.key)latest.current.props.onClose();
    },[]);
    return <>{windows.map(item=><ConversationWindow key={item.key} item={item} shared={props} restore={restore} collapse={collapse} close={close}/>)}</>;
};
