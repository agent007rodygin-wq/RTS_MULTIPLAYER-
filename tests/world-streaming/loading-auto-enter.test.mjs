import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {shouldLoadLoadingVideo} from '../../src/game/ui/loadingVideoPolicy.js';
const source=fs.readFileSync(new URL('../../LoadingScreen.tsx',import.meta.url),'utf8');
const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React}}).outputText;
function harness(connection){
 const refs=[],states=[];let cursor=0,stateCursor=0;const effects=[],exits=[],tracks=[];
 const React={createElement:(type,props,...children)=>({type,props:props||{},children}),
 useState:v=>{const i=stateCursor++;if(!(i in states))states[i]=typeof v==='function'?v():v;return [states[i],value=>{states[i]=value;}];},useRef:v=>refs[cursor++]??(refs[cursor-1]={current:v}),useEffect:fn=>effects.push(fn)};
 const context=vm.createContext({navigator:{connection,onLine:true},window:new EventTarget(),exports:{},require:id=>id==='react'?{...React,default:React}:id.includes('notificationLanguage')?{notificationTranslator:()=>text=>text}:id.includes('loadingVideoPolicy')?{shouldLoadLoadingVideo}:id.includes('mojibake')?{repairMojibakeCp1251Utf8:s=>s}:{},Math});
 vm.runInContext(js,context);const Component=context.exports.default;
 return {exits,tracks,effects,render(props){cursor=0;stateCursor=0;return Component({user:{uid:'u'},loadingReady:false,loadingProgress:0,authEmail:'',authPassword:'',regPlayerName:'',authError:null,isLoggingIn:false,isRegisterMode:false,setIsLoadingScreen:v=>exits.push(v),setCurrentTrackIndex:v=>tracks.push(v),...props});},flush(){for(const f of effects.splice(0)){f();f();}}};
}
test('ready authenticated loader enters automatically at 24%, once even under effect replay',()=>{
 const h=harness();h.render({loadingReady:true,loadingProgress:24});h.flush();
 assert.deepEqual(h.exits,[false]);assert.equal(h.tracks.length,1);assert.ok(h.tracks[0]>=1&&h.tracks[0]<=83);
});
test('does not enter before readiness or login',()=>{
 for(const props of [{loadingReady:false,loadingProgress:100},{user:null,loadingReady:true,loadingProgress:100}]){
 const h=harness();h.render(props);h.flush();assert.equal(h.exits.length,0);
 }
});
test('render removes the click prompt and never displays premature 100%',()=>{
 const h=harness();const tree=h.render({loadingReady:false,loadingProgress:100});
 function text(n){if(n==null)return '';if(typeof n==='string'||typeof n==='number')return String(n);if(Array.isArray(n))return n.map(text).join('');return text(n.children);}
 const content=text(tree);
 assert.equal(content.includes('Press anywhere to begin'),false);
 assert.ok(content.includes('Loading... 99%'));
 assert.ok(content.includes('горизонтальном положении'));
});

test('a stalled startup offers a retry without entering an incomplete world',()=>{
 const h=harness();let retries=0;
 const tree=h.render({language:'en',loadingProgress:70,startupError:'Connection interrupted',onRetryStartup:()=>retries++});
 function find(node) {
  if (!node || typeof node !== 'object') return undefined;
  if (node.type === 'button' && node.children.includes('Retry loading')) return node;
  const children = Array.isArray(node) ? node : node.children || [];
  return children.map(find).find(Boolean);
 }
 const retry=find(tree);assert.ok(retry);
 retry.props.onClick();
 h.flush();
 assert.equal(retries,1);
 assert.deepEqual(h.exits,[]);
});

function findVideo(node) {
 if (!node || typeof node !== 'object') return undefined;
 if (node.type === 'video') return node;
 return (Array.isArray(node) ? node : node.children || []).map(findVideo).find(Boolean);
}

test('slow or unknown connections never mount the optional loading video',()=>{
 for(const connection of [undefined, {effectiveType:'3g',saveData:false,downlink:1,rtt:300}]){
  const h=harness(connection);
  assert.equal(findVideo(h.render({})),undefined);
  h.flush();
  assert.equal(findVideo(h.render({})),undefined);
 }
});

test('fast connections mount the video after the initial render and retire it on downgrade',()=>{
 const connection=Object.assign(new EventTarget(),{effectiveType:'4g',saveData:false,downlink:20,rtt:50});
 const h=harness(connection);
 assert.equal(findVideo(h.render({})),undefined);
 h.flush();
 assert.ok(findVideo(h.render({})));
 connection.downlink=1;
 connection.dispatchEvent(new Event('change'));
 assert.equal(findVideo(h.render({})),undefined);
 connection.downlink=20;
 connection.dispatchEvent(new Event('change'));
 assert.equal(findVideo(h.render({})),undefined);
});
