import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as appearance from '../../src/game/chat/privateChatAppearance.js';
import {createChatDraftStore} from '../../src/game/chat/chatDraftStore.js';
const code=ts.transpileModule(fs.readFileSync(new URL('../../src/components/game/ChatModals.tsx',import.meta.url),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React}}).outputText;
function harness(send=async()=>true, uploadPrivateChatVideo){
 const hooks=[];let cursor=0,parentChanges=0;
 const React={createElement:(type,props,...children)=>typeof type==='function'?type({...props,children}):({type,props:props||{},children}),memo:c=>c,useEffect(){},useLayoutEffect(){},useImperativeHandle(){},forwardRef:fn=>fn,useSyncExternalStore:(_,getSnapshot)=>getSnapshot(),
 useState(initial){const index=cursor++;if(!(index in hooks))hooks[index]=typeof initial==='function'?initial():initial;return [hooks[index],v=>{hooks[index]=typeof v==='function'?v(hooks[index]):v;}];},
 useRef(initial){const i=cursor++;return hooks[i]||(hooks[i]={current:initial});}};
 let draftComponents={};
 const context=vm.createContext({exports:{},document:{body:{}},require:id=>id.includes('notificationLanguage')?{useNotificationText:()=>text=>text}:id.endsWith('/pocketbase')?{uploadPrivateChatVideo}:id.includes('privateChatAppearance')?appearance:id.includes('chatDraftStore')?{createChatDraftStore}:id.includes('ChatDraftInput')?draftComponents:id==='react-dom'?{createPortal:node=>node}:id==='react'?{...React,default:React}:id.includes('chatEmojis')?{KOLOBOK_EMOJIS:[{code:':smile:',url:'/smile'}],CHAT_EMOJI_RENDER_ENTRIES:[{code:':smile:',url:'/smile'}]}:id.includes('ChatPanel')?{TELEGRAM_REACTIONS:[]}:id.includes('mojibake')?{repairMojibakeCp1251Utf8:s=>s}:{},Map,Set,Date,console});
 vm.runInContext('(function(){'+ts.transpileModule(fs.readFileSync(new URL('../../src/components/game/ChatDraftInput.tsx',import.meta.url),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React}}).outputText+'})()',context);draftComponents={...context.exports};context.exports={};
 vm.runInContext(code,context);const Component=context.exports.PrivateChatModal;
 const props={isOpen:true,onClose(){},activePrivateChat:'other',activePrivateChatId:'me_other',allUsers:{other:{uid:'other',name:'Other'}},privateMessages:[],user:{uid:'me'},playerAvatar:null,playerName:'Me',privateMessageText:'',setPrivateMessageText(){parentChanges++;},onSendPrivateMessage:send,chatMode:'mail'};
 return {render(){cursor=0;return Component(props);},get parentChanges(){return parentChanges;}};
}
function find(node,predicate){if(!node||typeof node!=='object')return null;if(Array.isArray(node)){for(const n of node){const match=find(n,predicate);if(match)return match;}return null;}if(predicate(node))return node;return find(node.children,predicate);}
function text(node){if(node==null)return '';if(typeof node!=='object')return String(node);return Array.isArray(node)?node.map(text).join(''):text(node.children);}
const input=tree=>find(tree,n=>n.type==='input'&&n.props.placeholder?.startsWith('Написать'));
const sendButton=tree=>find(tree,n=>n.type==='button'&&(n.props['aria-label']==='Отправить письмо'||text(n).includes('Отправить письмо')));
test('typing updates only the composer, never parent game state',()=>{
 const h=harness();input(h.render()).props.onChange({target:{value:'hello'}});
 assert.equal(h.parentChanges,0);assert.equal(input(h.render()).props.value,'hello');
});
test('failed send retains draft, successful send clears only its unchanged draft',async()=>{
 let ok=false;const calls=[];const h=harness(async(...args)=>{calls.push(args);return ok;});
 input(h.render()).props.onChange({target:{value:'hello'}});await sendButton(h.render()).props.onClick();
 assert.equal(calls[0][0],'hello');assert.equal(input(h.render()).props.value,'hello');
 ok=true;await sendButton(h.render()).props.onClick();assert.equal(input(h.render()).props.value,'');
});
test('rapid double-send is coalesced and newly typed draft survives an older acknowledgement',async()=>{
 let resolve;let calls=0;const h=harness(()=>{calls++;return new Promise(r=>resolve=r);});
 input(h.render()).props.onChange({target:{value:'first'}});const click=sendButton(h.render()).props.onClick;
 const pending=click();await click();assert.equal(calls,1);
 assert.equal(input(h.render()).props.value,'');
 input(h.render()).props.onChange({target:{value:'next'}});resolve(true);await pending;
 assert.equal(input(h.render()).props.value,'next');
});

test('the camera file picker can send a video without message text and reuses the upload after a failed send',async()=>{
 const calls=[];let uploads=0;
 const attachment={url:'/api/basingse/private-chat-video/example.mp4',expiresAt:Date.now()+600000};
 const file={type:'video/mp4',size:123,name:'clip.mp4'};
 const h=harness(async(...args)=>{calls.push(args);return calls.length>1;},async(selected,recipient)=>{
  uploads++;assert.equal(selected,file);assert.equal(recipient,'other');return attachment;
 });
 const picker=find(h.render(),n=>n.type==='input'&&n.props.type==='file');
 assert.match(picker.props.accept,/video\/mp4/);
 await picker.props.onChange({target:{files:[file],value:'clip.mp4'}});
 assert.match(text(h.render()),/clip\.mp4/);
 await sendButton(h.render()).props.onClick();
 assert.match(text(h.render()),/clip\.mp4/);
 await sendButton(h.render()).props.onClick();
 assert.equal(calls[0][0],'');
 assert.equal(calls[0][1],attachment);
 assert.equal(uploads,1);
 assert.doesNotMatch(text(h.render()),/clip\.mp4/);
});
