import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const path=process.argv[2]||'scratch/perf/chat-recovery/index-DiNI5X_D-chatfix-candidate.js';
const bundle=fs.readFileSync(path,'utf8');
const begin=bundle.indexOf('MD=({'),end=bundle.indexOf(',ID=p.memo(MD',begin);
const states=[];let cursor=0,parentUpdates=0,lastSent;
const context={Pm:()=>null,console,SD:{normal:'14px'},window:{},document:{},setInterval,clearInterval,
 p:{useState(initial){const i=cursor++;if(!(i in states))states[i]=typeof initial==='function'?initial():initial;return [states[i],v=>states[i]=typeof v==='function'?v(states[i]):v]},useRef(value){const i=cursor++;return states[i]||(states[i]={current:value})},useEffect(){},useCallback(fn){cursor++;return fn}},
 e:{jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})}};
const component=vm.runInNewContext('('+bundle.slice(begin+3,end)+')',context);
const props={isOpen:true,activePrivateChat:'other',activePrivateChatId:'mine_other',allUsers:{},privateMessages:[],user:{uid:'mine'},privateMessageText:'',setPrivateMessageText:value=>{parentUpdates++;props.privateMessageText=typeof value==="function"?value(props.privateMessageText):value},onSendPrivateMessage:(image,text)=>{lastSent=text;return true},onClose(){}};
function render(){cursor=0;return component(props)}
function find(node,predicate){if(!node||typeof node!=='object')return; if(predicate(node))return node;const children=node.props?.children;for(const child of Array.isArray(children)?children:[children]){const result=find(child,predicate);if(result)return result}}
let tree=render();
const target='быстрый набор текста '.repeat(20);
for(let i=1;i<=target.length;i++){find(tree,n=>n.type==='input'&&n.props.type==='text').props.onChange({target:{value:target.slice(0,i)}});tree=render()}
assert.equal(find(tree,n=>n.type==='input'&&n.props.type==='text').props.value,target,'rapid typing retains every character');
for(let i=target.length-1;i>=0;i--){find(tree,n=>n.type==='input'&&n.props.type==='text').props.onChange({target:{value:target.slice(0,i)}});tree=render()}
assert.equal(find(tree,n=>n.type==='input'&&n.props.type==='text').props.value,'','Backspace clears draft');
assert.equal(parentUpdates,0,'typing and deletion must not update parent game state');
find(tree,n=>n.type==='input'&&n.props.type==='text').props.onChange({target:{value:'последний символ Я'}});tree=render();
find(tree,n=>n.type==='input'&&n.props.type==='text').props.onKeyDown({key:'Enter'});
await Promise.resolve();assert.equal(lastSent,'последний символ Я','send uses latest local draft');
tree=render();assert.equal(find(tree,n=>n.type==='input'&&n.props.type==='text').props.value,'','successful send clears local draft');
props.onSendPrivateMessage=()=>false;
find(tree,n=>n.type==='input'&&n.props.type==='text').props.onChange({target:{value:'сохранить при отказе'}});tree=render();
find(tree,n=>n.type==='input'&&n.props.type==='text').props.onKeyDown({key:'Enter'});await Promise.resolve();tree=render();
assert.equal(find(tree,n=>n.type==='input'&&n.props.type==='text').props.value,'сохранить при отказе','rejected send preserves draft');
console.log('PASS: rapid typing, Backspace, zero parent updates, Enter sends latest text');
