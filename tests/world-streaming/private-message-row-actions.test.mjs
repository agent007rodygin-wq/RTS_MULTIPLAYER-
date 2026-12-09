import{test}from'node:test';import assert from'node:assert/strict';import fs from'node:fs';import vm from'node:vm';import ts from'typescript';
const source=fs.readFileSync(new URL('../../src/components/game/ChatModals.tsx',import.meta.url),'utf8');
const js=ts.transpileModule(source+'\nexport const TestRow = PrivateMessageRow;',{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React}}).outputText;
const reactions=[{id:'heart',label:'Любовь',url:'/heart',emoji:'❤️'}];
function harness(){const React={memo:fn=>fn,createElement:(type,props,...children)=>({type,props:props||{},children})};const exports={};vm.runInNewContext(js,{exports,require:id=>id.includes('ForwardChatMessageModal')?{ForwardChatButton:'ForwardChatButton'}:id.includes('notificationLanguage')?{useNotificationText:()=>text=>text}:id==='react'?{...React,default:React}:id.includes('chatEmojis')?{KOLOBOK_EMOJIS:[],CHAT_EMOJI_RENDER_ENTRIES:[]}:id.includes('ChatPanel')?{TELEGRAM_REACTIONS:reactions,renderQuickChatReactions:text=>text}:id.includes('mojibake')?{repairMojibakeCp1251Utf8:s=>s}:{},Date,Map,Set,console});const actionsRef={current:{elements:new Map(),reactorName:()=> 'Player',react(){},reply(){},showImage(){},openDelete(){},openReactions(){},scrollToMessage(){}}};const msg={id:'msg',senderId:'self',receiverId:'other',timestamp:100,text:'hello',read:true,reactions:{heart:['other']}};const props={msg,userId:'self',playerAvatar:null,playerName:'Self',isAnonymousView:false,targetName:'Partner',activeFontSize:'14px',isHighlighted:false,replyAvailable:true,isImageExpired:false,reactorNamesKey:'other:Player',imageTimerTick:0,actionsRef};return{render:overrides=>exports.TestRow({...props,...overrides}),props,actionsRef,msg};}
function find(node,predicate){if(!node||typeof node!=='object')return null;if(Array.isArray(node)){for(const item of node){const found=find(item,predicate);if(found)return found;}return null;}return predicate(node)?node:find(node.children,predicate);}
test('an unchanged row action uses latest reaction callback and latest reply handler',()=>{const h=harness(),row=h.render();let reacted=false,replied=false;h.actionsRef.current={...h.actionsRef.current,react:(id,reaction)=>{assert.equal(id,'msg');assert.equal(reaction,'heart');reacted=true;},reply:message=>{assert.equal(message,h.msg);replied=true;}};find(row,n=>n.type==='button'&&n.props.title?.startsWith('Любовь:')).props.onClick({stopPropagation(){}});find(row,n=>n.props.title==='Ответить на сообщение').props.onClick();assert.ok(reacted&&replied);});
test('row DOM registration is removed when unmounted',()=>{const h=harness(),row=h.render(),node={};row.props.ref(node);assert.equal(h.actionsRef.current.elements.get('msg'),node);row.props.ref(null);assert.equal(h.actionsRef.current.elements.size,0);});
test('expired image renders expiration notice instead of active image',()=>{const h=harness();const row=h.render({msg:{...h.msg,imageUrl:'/temporary',imageExpiresAt:1},isImageExpired:true});assert.ok(find(row,n=>n.type==='span'&&n.children?.includes('Изображение удалено (срок 10 мин истек)')));assert.equal(find(row,n=>n.type==='img'&&n.props.src==='/temporary'),null);});

test('vertical actions are on the right, with the pin before the time', () => {
    for (const userId of ['self', 'other']) {
        const row = harness().render({userId});
        const bubble = find(row, node => 'data-message-bubble' in node.props);
        const actions = find(row, node => 'data-message-actions' in node.props);
        assert.equal(find(bubble, node => node === actions), null);
        const group = find(row, node => node.children?.includes(bubble) && node.children.includes(actions));
        assert.ok(group.children.indexOf(bubble) < group.children.indexOf(actions));
        const metadata = find(bubble, node => node.children?.[0]?.props?.['aria-pressed'] !== undefined);
        assert.equal(metadata.children[1].type, 'div');
        assert.match(actions.props.className, /flex-col/);
        assert.deepEqual(Array.from(actions.children, node => node.props.title || node.type), [
            'ForwardChatButton',
            'Добавить реакцию',
            'Ответить на сообщение',
        ]);
    }
});
